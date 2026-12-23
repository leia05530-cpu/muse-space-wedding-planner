DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE settings (
  id INTEGER PRIMARY KEY,
  partner_a TEXT NOT NULL DEFAULT '',
  partner_b TEXT NOT NULL DEFAULT '',
  wedding_date TEXT NOT NULL DEFAULT '',
  venue TEXT NOT NULL DEFAULT '',
  total_budget INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE guests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  side TEXT NOT NULL DEFAULT '共同',
  grp TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  rsvp TEXT NOT NULL DEFAULT '待确认',
  headcount INTEGER NOT NULL DEFAULT 1,
  table_no TEXT NOT NULL DEFAULT '',
  dietary TEXT NOT NULL DEFAULT '',
  gift INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE vendors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL DEFAULT '其他',
  name TEXT NOT NULL,
  contact TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  quote INTEGER NOT NULL DEFAULT 0,
  paid INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT '洽谈中',
  due_date TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE budget_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL DEFAULT '其他',
  name TEXT NOT NULL,
  planned INTEGER NOT NULL DEFAULT 0,
  actual INTEGER NOT NULL DEFAULT 0,
  paid INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '筹备',
  due_date TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT '普通',
  done INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT ''
);
