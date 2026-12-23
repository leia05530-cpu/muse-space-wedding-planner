import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  partnerA: text("partner_a").notNull().default(""),
  partnerB: text("partner_b").notNull().default(""),
  weddingDate: text("wedding_date").notNull().default(""),
  venue: text("venue").notNull().default(""),
  totalBudget: integer("total_budget").notNull().default(0),
});

export const guests = sqliteTable("guests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  side: text("side").notNull().default("共同"),
  grp: text("grp").notNull().default(""),
  phone: text("phone").notNull().default(""),
  rsvp: text("rsvp").notNull().default("待确认"),
  headcount: integer("headcount").notNull().default(1),
  tableNo: text("table_no").notNull().default(""),
  dietary: text("dietary").notNull().default(""),
  gift: integer("gift").notNull().default(0),
  note: text("note").notNull().default(""),
});

export const vendors = sqliteTable("vendors", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  category: text("category").notNull().default("其他"),
  name: text("name").notNull(),
  contact: text("contact").notNull().default(""),
  phone: text("phone").notNull().default(""),
  quote: integer("quote").notNull().default(0),
  paid: integer("paid").notNull().default(0),
  status: text("status").notNull().default("洽谈中"),
  dueDate: text("due_date").notNull().default(""),
  note: text("note").notNull().default(""),
});

export const budgetItems = sqliteTable("budget_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  category: text("category").notNull().default("其他"),
  name: text("name").notNull(),
  planned: integer("planned").notNull().default(0),
  actual: integer("actual").notNull().default(0),
  paid: integer("paid").notNull().default(0),
  note: text("note").notNull().default(""),
});

export const tasks = sqliteTable("tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  category: text("category").notNull().default("筹备"),
  dueDate: text("due_date").notNull().default(""),
  priority: text("priority").notNull().default("普通"),
  done: integer("done").notNull().default(0),
  note: text("note").notNull().default(""),
});
