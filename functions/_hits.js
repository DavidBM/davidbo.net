// One row per day, page and source, with counters in it. Never a row per visitor.
const TABLE = `CREATE TABLE IF NOT EXISTS hits (
  day TEXT NOT NULL, kind TEXT NOT NULL, page TEXT NOT NULL, target TEXT NOT NULL,
  ref TEXT NOT NULL, source TEXT NOT NULL, country TEXT NOT NULL,
  views INTEGER NOT NULL, visits INTEGER NOT NULL,
  PRIMARY KEY (day, kind, page, target, ref, source, country)
) WITHOUT ROWID`;
const ADD = `INSERT INTO hits VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1, ?8)
  ON CONFLICT DO UPDATE SET views = views + 1, visits = visits + ?8`;

// Never throws: a page must not break because it could not be counted.
export async function count(db, { kind, page, target = '', ref = '', source = '', country = '', visit = 0 }) {
  const add = () => db.prepare(ADD)
    .bind(new Date().toISOString().slice(0, 10), kind, page, target, ref, source, country, visit).run();
  try {
    try {
      await add();
    } catch (error) {
      if (!/no such table/.test(String(error))) throw error;
      await db.prepare(TABLE).run();
      await add();
    }
  } catch (error) {
    console.error('hit not counted', String(error));
  }
}
