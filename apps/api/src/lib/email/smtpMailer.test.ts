import type { Socket } from "bun";
import { afterEach, describe, expect, it } from "bun:test";
import { createMemoryLogger } from "../../test/memoryLogger";
import { createMailer, disabledMailer, MailError } from "./mailer";
import { createSmtpMailer } from "./smtpMailer";

const stops: (() => void)[] = [];

afterEach(() => {
  for (const stop of stops.splice(0)) {
    stop();
  }
});

/** Just enough SMTP (no TLS, no auth) to receive one message */
function startFakeSmtp(): { port: number; received: string[] } {
  const received: string[] = [];
  const server = Bun.listen<{ data: string; inData: boolean }>({
    hostname: "127.0.0.1",
    port: 0,
    socket: {
      open(socket) {
        socket.data = { data: "", inData: false };
        socket.write("220 fake ESMTP\r\n");
      },
      data(socket: Socket<{ data: string; inData: boolean }>, chunk) {
        const state = socket.data;
        state.data += chunk.toString();
        if (state.inData) {
          if (state.data.endsWith("\r\n.\r\n")) {
            received.push(state.data);
            state.data = "";
            state.inData = false;
            socket.write("250 queued\r\n");
          }
          return;
        }
        for (const line of state.data.split("\r\n").filter(Boolean)) {
          const command = line.slice(0, 4).toUpperCase();
          if (command === "EHLO") {
            socket.write("250 fake\r\n");
          } else if (command === "DATA") {
            socket.write("354 go ahead\r\n");
            state.inData = true;
          } else if (command === "QUIT") {
            socket.write("221 bye\r\n");
            socket.end();
          } else {
            socket.write("250 ok\r\n");
          }
        }
        if (!state.inData) {
          state.data = "";
        }
      },
    },
  });
  stops.push(() => server.stop(true));
  return { port: server.port, received };
}

const smtp = { host: "127.0.0.1", port: 25, security: "none" as const, username: "", password: "" };

describe("createMailer", () => {
  it("is disabled without a host", () => {
    const mailer = createMailer({ smtp: { ...smtp, host: "" }, from: "" }, createMemoryLogger());
    expect(mailer.enabled).toBe(false);
  });

  it("refuses to send when disabled", async () => {
    await expect(disabledMailer.sendMail({ to: "a@example.com", subject: "s", text: "t", html: "h" })).rejects.toBeInstanceOf(MailError);
  });
});

describe("the SMTP mailer", () => {
  it("hands a message to the server with the configured sender", async () => {
    const server = startFakeSmtp();
    const mailer = createSmtpMailer({ smtp: { ...smtp, port: server.port }, from: "Recipes <recipes@example.com>" }, createMemoryLogger());
    expect(mailer.enabled).toBe(true);
    await mailer.sendMail({ to: "cook@example.com", subject: "Hello there", text: "Plain body", html: "<p>Html body</p>" });
    expect(server.received).toHaveLength(1);
    const message = server.received[0];
    expect(message).toContain("From: Recipes <recipes@example.com>");
    expect(message).toContain("To: cook@example.com");
    expect(message).toContain("Subject: Hello there");
    expect(message).toContain("Plain body");
  });

  it("fails with a short reason that leaves out the credentials", async () => {
    const log = createMemoryLogger();
    // Nothing listens on port 1
    const mailer = createSmtpMailer({ smtp: { ...smtp, port: 1, username: "mailuser", password: "s3cret-pass" }, from: "r@example.com" }, log);
    const failure = await mailer.sendMail({ to: "a@example.com", subject: "s", text: "t", html: "h" }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(MailError);
    expect(log.records).toHaveLength(1);
    expect(log.records[0]).toMatchObject({ level: "warn", area: "email", message: "Sending an email failed" });
    const logged = JSON.stringify(log.records) + String((failure as MailError).message);
    expect(logged).not.toContain("s3cret-pass");
    expect(logged).not.toContain("mailuser");
    expect(logged).not.toContain("a@example.com");
    expect((failure as MailError).reason).toMatch(/^[A-Z]+$/);
  });
});
