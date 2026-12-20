import type { Server } from "node:net";
import { Buffer } from "node:buffer";
import { createServer } from "node:net";

export interface SinkMail {
  from: string;
  to: string[];
  subject: string;
  /** The message as text, with quoted-printable decoded, so a link can be found in it */
  body: string;
}

export interface SmtpSink {
  port: number;
  mails: SinkMail[];
  /** The first mail to the address (with a subject that matches, if given); waits until there is one */
  waitForMail: (to: string, subject?: RegExp) => Promise<SinkMail>;
  close: () => Promise<void>;
}

function decodeQuotedPrintable(text: string): string {
  return text.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)));
}

/** Unfolds the header lines and reads the subject, which may be encoded as `=?UTF-8?Q?...?=` */
function subjectOf(headers: string): string {
  const unfolded = headers.replace(/\r?\n[ \t]+/g, " ");
  const raw = /^subject: ?(.*)$/im.exec(unfolded)?.[1]?.trim() ?? "";
  return raw.replace(/=\?utf-8\?([qb])\?([^?]*)\?=/gi, (_, kind: string, value: string) =>
    kind.toLowerCase() === "q" ? decodeQuotedPrintable(value.replace(/_/g, " ")) : Buffer.from(value, "base64").toString("utf8"));
}

function parseMail(raw: string, from: string, to: string[]): SinkMail {
  const split = raw.indexOf("\r\n\r\n");
  const headers = raw.slice(0, split);
  return { from, to, subject: subjectOf(headers), body: decodeQuotedPrintable(raw.slice(split + 4)) };
}

/**
 * An SMTP server that keeps every message in memory, for the specs that need the app to send real mail.
 * It speaks just enough SMTP for nodemailer without TLS or login (`email.smtp.security: none`).
 */
export async function startSmtpSink(): Promise<SmtpSink> {
  const mails: SinkMail[] = [];
  const server: Server = createServer((socket) => {
    let buffer = "";
    let data: string | null = null;
    let from = "";
    let to: string[] = [];
    const reply = (line: string) => socket.write(`${line}\r\n`);
    reply("220 sink ready");
    socket.on("error", () => {});
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      for (;;) {
        if (data !== null) {
          const end = buffer.indexOf("\r\n.\r\n");
          if (end === -1) {
            return;
          }
          mails.push(parseMail(`${data}${buffer.slice(0, end)}`, from, to));
          buffer = buffer.slice(end + 5);
          data = null;
          reply("250 queued");
          continue;
        }
        const lineEnd = buffer.indexOf("\r\n");
        if (lineEnd === -1) {
          return;
        }
        const line = buffer.slice(0, lineEnd);
        buffer = buffer.slice(lineEnd + 2);
        const command = line.slice(0, 4).toUpperCase();
        if (command === "EHLO" || command === "HELO") {
          reply("250 sink");
        } else if (command === "MAIL") {
          from = /<([^>]*)>/.exec(line)?.[1] ?? "";
          to = [];
          reply("250 ok");
        } else if (command === "RCPT") {
          to.push(/<([^>]*)>/.exec(line)?.[1] ?? "");
          reply("250 ok");
        } else if (command === "DATA") {
          data = "";
          reply("354 go ahead");
        } else if (command === "QUIT") {
          reply("221 bye");
          socket.end();
        } else {
          reply("250 ok");
        }
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };
  return {
    port,
    mails,
    async waitForMail(to, subject) {
      const found = () => mails.find((mail) => mail.to.includes(to) && (!subject || subject.test(mail.subject)));
      for (let attempt = 0; attempt < 100 && !found(); attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      const mail = found();
      if (!mail) {
        throw new Error(`No mail for ${to} arrived; the sink holds: ${mails.map((item) => `${item.to.join(",")}: ${item.subject}`).join(" | ") || "nothing"}`);
      }
      return mail;
    },
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
