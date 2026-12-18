import type { LogEntry } from "@risu/shared/log";
import type { FC } from "react";
import { Accordion, Chip } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "../../../utils/admin/formatDate";
import { formatLogTime, LOG_LEVEL_COLOR, logFieldText } from "../../../utils/admin/logEntries";

/** One entry: level, area, time and message; opening it shows the details. */
export const LogRow: FC<{ entry: LogEntry }> = ({ entry }) => {
  const { t } = useTranslation("admin");
  const fields = Object.entries(entry.fields);
  return (
    <Accordion.Item id={String(entry.id)}>
      <Accordion.Heading>
        <Accordion.Trigger className="log-row">
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="flex items-center gap-2">
              <Chip size="sm" variant="soft" color={LOG_LEVEL_COLOR[entry.level]}>
                {t(`logs.levelName.${entry.level}`)}
              </Chip>
              <span className="hint truncate">{t(`logs.areas.${entry.area}`)}</span>
              <time className="hint ms-auto shrink-0" dateTime={entry.time}>
                {formatLogTime(entry.time)}
              </time>
            </span>
            <span className="log-message">{entry.message}</span>
          </span>
          <Accordion.Indicator />
        </Accordion.Trigger>
      </Accordion.Heading>
      <Accordion.Panel>
        <Accordion.Body className="flex flex-col gap-2">
          <span className="hint">{formatDateTime(entry.time)}</span>
          {fields.length === 0 ? (
            <span className="hint">{t("logs.noDetails")}</span>
          ) : (
            <dl className="log-fields">
              {fields.map(([name, value]) => (
                <div key={name} className="contents">
                  <dt>{name}</dt>
                  <dd>{logFieldText(value)}</dd>
                </div>
              ))}
            </dl>
          )}
        </Accordion.Body>
      </Accordion.Panel>
    </Accordion.Item>
  );
};
