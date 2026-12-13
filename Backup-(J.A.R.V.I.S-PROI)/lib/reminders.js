import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const TIME_ZONE = "Europe/Lisbon";
const LOCAL_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function localParts(date) {
  const parts = LOCAL_DATE_FORMATTER.formatToParts(date);
  return Object.fromEntries(
    parts
      .filter(({ type }) => type !== "literal")
      .map(({ type, value }) => [type, Number(value)]),
  );
}

function timezoneOffsetMinutes(date) {
  const parts = localParts(date);
  const localAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
  );
  return (localAsUtc - Math.floor(date.getTime() / 60_000) * 60_000) / 60_000;
}

function createLocalDateTime(now, hour, minute, dayOffset) {
  const today = localParts(now);
  const targetDate = new Date(Date.UTC(today.year, today.month - 1, today.day + dayOffset));
  const wallTimeAsUtc = Date.UTC(
    targetDate.getUTCFullYear(),
    targetDate.getUTCMonth(),
    targetDate.getUTCDate(),
    hour,
    minute,
  );
  let timestamp = wallTimeAsUtc - timezoneOffsetMinutes(new Date(wallTimeAsUtc)) * 60_000;
  timestamp = wallTimeAsUtc - timezoneOffsetMinutes(new Date(timestamp)) * 60_000;
  const candidate = new Date(timestamp);
  const actual = localParts(candidate);
  if (
    actual.year !== targetDate.getUTCFullYear()
    || actual.month !== targetDate.getUTCMonth() + 1
    || actual.day !== targetDate.getUTCDate()
    || actual.hour !== hour
    || actual.minute !== minute
  ) {
    throw new Error("Esse horário não existe no fuso Europe/Lisbon devido à mudança de horário.");
  }
  if (candidate <= now) {
    throw new Error("O horário indicado já passou. Escolha um horário futuro ou diga “amanhã”.");
  }
  return candidate.toISOString();
}

export function formatReminderDate(value) {
  return new Intl.DateTimeFormat("pt-PT", {
    timeZone: TIME_ZONE,
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

export function interpretLocalCommand(message, now = new Date()) {
  const prompt = message.trim().replace(/[?!.,;]+\s*$/u, "").trim();
  if (/^(?:que horas são(?: agora)?|qual é a hora(?: agora)?|hora agora)$/iu.test(prompt)) {
    const time = new Intl.DateTimeFormat("pt-PT", {
      timeZone: TIME_ZONE,
      hour: "2-digit",
      minute: "2-digit",
    }).format(now);
    return { type: "answer", answer: `Agora são ${time} em Lisboa.`, local: true };
  }
  if (/^(?:que dia é hoje|qual é a data(?: de hoje)?|data de hoje)$/iu.test(prompt)) {
    const date = new Intl.DateTimeFormat("pt-PT", {
      timeZone: TIME_ZONE,
      dateStyle: "full",
    }).format(now);
    return { type: "answer", answer: `Hoje é ${date}.`, local: true };
  }
  if (/^(?:(?:quais são )?(?:os )?meus lembretes|lista(?:r)?(?: os)? lembretes|ver lembretes)$/iu.test(prompt)) {
    return { type: "list", local: true };
  }
  const removeMatch = prompt.match(/^(?:cancela(?:r)?|apaga(?:r)?|remove(?:r)?)\s+(?:o\s+)?lembrete\s+(\d+)$/iu);
  if (removeMatch) {
    return { type: "remove", index: Number(removeMatch[1]), local: true };
  }

  if (!/^(?:lembra(?:-me)?|me lembra|me lembre|cria(?:r)?(?: um)? lembrete)\b/iu.test(prompt)) {
    return null;
  }

  const timeMatch = prompt.match(/(?:^|\s)(?:às|as)\s*(\d{1,2})(?::|h)(\d{2})\b/iu);
  if (!timeMatch) {
    return {
      type: "answer",
      answer: "Para criar um lembrete, diga por exemplo: “Lembra-me de ligar ao médico amanhã às 09:30”.",
      local: true,
    };
  }
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  if (hour > 23 || minute > 59) {
    return { type: "answer", answer: "Esse horário é inválido. Use o formato HH:MM, por exemplo 09:30.", local: true };
  }

  const dayOffset = /(?:^|\s)amanh[ãa](?:\s|$)/iu.test(prompt) ? 1 : 0;
  const reminderText = prompt
    .replace(/^\s*(?:lembra(?:-me)?|me lembra|me lembre|cria(?:r)?(?: um)? lembrete)\s*/iu, "")
    .replace(timeMatch[0], "")
    .replace(/(?:^|\s)(?:hoje|amanh[ãa])(?=\s|$)/giu, " ")
    .replace(/^\s*(?:de|para)\s*/iu, "")
    .replace(/[,.!?;:]+\s*$/u, "")
    .trim();
  if (!reminderText) {
    return { type: "answer", answer: "Diz o que queres que eu te lembre.", local: true };
  }
  if (reminderText.length > 300) {
    return { type: "answer", answer: "O texto do lembrete deve ter até 300 caracteres.", local: true };
  }

  try {
    return {
      type: "confirmation",
      reminder: {
        text: reminderText,
        dueAt: createLocalDateTime(now, hour, minute, dayOffset),
      },
      local: true,
    };
  } catch (error) {
    return { type: "answer", answer: error.message, local: true };
  }
}

export class ReminderStore {
  constructor(filePath) {
    this.filePath = filePath;
  }

  list() {
    if (!fs.existsSync(this.filePath)) return [];
    let records;
    try {
      records = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
    } catch (error) {
      throw new Error(`Não foi possível ler os lembretes locais: ${error.message}`);
    }
    if (
      !Array.isArray(records)
      || records.some((item) => (
        !item
        || typeof item.id !== "string"
        || typeof item.text !== "string"
        || typeof item.dueAt !== "string"
        || !Number.isFinite(Date.parse(item.dueAt))
        || typeof item.createdAt !== "string"
        || !(item.notifiedAt === null || typeof item.notifiedAt === "string")
      ))
    ) {
      throw new Error("O arquivo local de lembretes tem um formato inválido; os dados não foram alterados.");
    }
    return records;
  }

  create({ text, dueAt }, now = new Date()) {
    const normalizedText = typeof text === "string" ? text.trim() : "";
    const dueTimestamp = Date.parse(dueAt);
    if (!normalizedText || normalizedText.length > 300) {
      throw new Error("O lembrete deve ter texto entre 1 e 300 caracteres.");
    }
    if (!Number.isFinite(dueTimestamp) || dueTimestamp <= now.getTime()) {
      throw new Error("O horário do lembrete deve ser uma data futura válida.");
    }
    const reminder = {
      id: crypto.randomUUID(),
      text: normalizedText,
      dueAt: new Date(dueTimestamp).toISOString(),
      createdAt: now.toISOString(),
      notifiedAt: null,
    };
    this.write([...this.list(), reminder]);
    return reminder;
  }

  markNotified(id, now = new Date()) {
    const reminders = this.list();
    const reminder = reminders.find((item) => item.id === id);
    if (!reminder || reminder.notifiedAt || Date.parse(reminder.dueAt) > now.getTime()) {
      return null;
    }
    reminder.notifiedAt = now.toISOString();
    this.write(reminders);
    return reminder;
  }

  remove(id) {
    const reminders = this.list();
    const reminder = reminders.find((item) => item.id === id);
    if (!reminder) return null;
    this.write(reminders.filter((item) => item.id !== id));
    return reminder;
  }

  write(reminders) {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const temporaryPath = `${this.filePath}.${process.pid}.${crypto.randomUUID()}.tmp`;
    try {
      fs.writeFileSync(temporaryPath, `${JSON.stringify(reminders, null, 2)}\n`, { mode: 0o600 });
      fs.renameSync(temporaryPath, this.filePath);
    } catch (error) {
      try {
        fs.rmSync(temporaryPath, { force: true });
      } catch {
        // Preserve the original storage error.
      }
      throw new Error(`Não foi possível guardar os lembretes locais: ${error.message}`);
    }
  }
}
