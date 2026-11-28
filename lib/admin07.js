const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { notificationsConfigured, sendNotification } = require('./notifications');

const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const clean = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const validDate = value => value === '' || (
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
);
const documentPath = id => 'crm-documents/' + id;

async function load07(sql) {
  const [offers, documents] = await Promise.all([
    sql`select * from studio_offers order by updated_at desc`,
    sql`select * from studio_documents order by created_at desc`
  ]);
  return {
    offers, documents,
    integrations: {
      documents: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      notifications: notificationsConfigured()
    }
  };
}

async function exportData(sql, res, format) {
  // The table names are fixed here, independently of request parameters.
  const tables = [
    ['leads', sql`select * from leads`],
    ['clients', sql`select * from clients`],
    ['projects', sql`select * from projects`],
    ['tasks', sql`select * from tasks`],
    ['appointments', sql`select * from appointments`],
    ['project_finances', sql`select * from project_finances`],
    ['project_payments', sql`select * from project_payments`],
    ['websites', sql`select * from websites`],
    ['client_history', sql`select * from client_history`],
    ['project_checklist', sql`select * from project_checklist`],
    ['studio_offers', sql`select * from studio_offers`],
    ['studio_documents', sql`select * from studio_documents`],
  ];
  const results = await sql.transaction(tables.map(([, query]) => query), {
    isolationLevel: 'RepeatableRead', readOnly: true
  });
  const data = Object.fromEntries(tables.map(([name], index) => [name, results[index]]));
  const exportedAt = new Date().toISOString();
  const filename = 'civis-crm-' + exportedAt.slice(0, 10) + '.' + format;
  let content = JSON.stringify({ version: 1, exportedAt, data }, null, 2);
  let contentType = 'application/json; charset=utf-8';
  if (format === 'xlsx') {
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    for (const [name, rows] of Object.entries(data)) {
      const sheet = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
      const columns = Object.keys(rows[0] || {});
      sheet.columns = columns.map(key => ({ header: key, key, width: 25 }));
      for (const row of rows) sheet.addRow(columns.map(key => {
        const value = row[key];
        return value !== null && typeof value === 'object' ? JSON.stringify(value) : value;
      }));
      sheet.getRow(1).font = { bold: true };
    }
    content = Buffer.from(await workbook.xlsx.writeBuffer());
    contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', 'attachment; filename="' + filename + '"');
  return res.send(content);
}

async function handle07(req, res, sql, body) {
  const fail = (error, status = 400) => res.status(status).json({ error });
  if (req.method === 'GET' && ['json', 'xlsx'].includes(req.query?.export)) {
    return exportData(sql, res, req.query.export);
  }
  const documentId = req.query?.document;
  if (req.method === 'GET' && documentId !== undefined) {
    if (!uuid(documentId)) return fail('Érvénytelen dokumentumazonosító.');
    const [doc] = await sql`select filename from studio_documents where id=${documentId}`;
    if (!doc) return fail('A dokumentum nem található.', 404);
    if (!process.env.BLOB_READ_WRITE_TOKEN) return fail('A dokumentumtár nincs bekötve.', 503);
    const { get } = await import('@vercel/blob');
    const file = await get(documentPath(documentId), { access: 'private' });
    if (file?.statusCode !== 200) return fail('A fájl nem található a dokumentumtárban.', 404);
    const encodedName = encodeURIComponent(doc.filename).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16));
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + encodedName);
    await pipeline(Readable.fromWeb(file.stream), res);
    return;
  }
  if (body.action === 'offer-save') {
    const { id, client_id, project_id, due_date, valid_until, status, items } = body;
    const number = clean(body.number, 80);
    if (!uuid(id) || !uuid(client_id) || (project_id && !uuid(project_id)) ||
        !number || !validDate(due_date) || !validDate(valid_until) ||
        !['draft', 'sent', 'accepted', 'rejected'].includes(status) ||
        !Array.isArray(items) || !items.length || items.length > 50) {
      return fail('Ellenőrizd az ajánlat adatait.');
    }
    const lines = items.map(item => ({ name: clean(item?.name, 250), amount: item?.amount }));
    if (lines.some(line => !line.name || !Number.isSafeInteger(line.amount) ||
        line.amount < 0 || line.amount > 999999999999)) {
      return fail('Minden tételhez adj meg megnevezést és egész forintösszeget.');
    }
    const project = project_id || null;
    if (project) {
      const [row] = await sql`select id from projects where id=${project} and client_id=${client_id}`;
      if (!row) return fail('A projekt nem ehhez az ügyfélhez tartozik.');
    }
    try {
      await sql`insert into studio_offers (id, number, client_id, project_id, items, payment_terms, due_date, valid_until, status)
        values (${id}, ${number}, ${client_id}, ${project}, ${JSON.stringify(lines)}::jsonb,
        ${clean(body.payment_terms, 5000)}, ${due_date || null}, ${valid_until || null}, ${status})
        on conflict (id) do update set number=excluded.number, client_id=excluded.client_id,
        project_id=excluded.project_id, items=excluded.items, payment_terms=excluded.payment_terms,
        due_date=excluded.due_date, valid_until=excluded.valid_until, status=excluded.status, updated_at=now()`;
    } catch (error) {
      if (error.code === '23505') return fail('Ez az ajánlatszám már szerepel.', 409);
      if (error.code === '23503') return fail('Az ügyfél vagy a projekt nem található.', 409);
      throw error;
    }
    return res.json({ ok: true });
  }
  if (body.action === 'document-upload') {
    const { project_id, data } = body;
    const filename = clean(body.filename, 200).toWellFormed().replace(/[\u0000-\u001f\u007f/\\]/g, '_');
    if (!uuid(project_id) || !filename || typeof data !== 'string' ||
        data.length > 4000000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
      return fail('Érvénytelen fájl vagy projekt. A mérethatár 3 MB.');
    }
    if (!process.env.BLOB_READ_WRITE_TOKEN) return fail('A dokumentumtár nincs bekötve.', 503);
    const bytes = Buffer.from(data, 'base64');
    if (!bytes.length || bytes.toString('base64') !== data) return fail('A fájl adatai hibásak.');
    const [project] = await sql`select id from projects where id=${project_id}`;
    if (!project) return fail('A projekt nem található.', 404);
    const { put, del } = await import('@vercel/blob');
    const id = require('node:crypto').randomUUID();
    const blob = await put(documentPath(id), bytes, {
      access: 'private', contentType: 'application/octet-stream', addRandomSuffix: false
    });
    try {
      await sql`insert into studio_documents(id, project_id, filename, byte_count)
        values (${id}, ${project_id}, ${filename}, ${bytes.length})`;
    } catch (error) {
      // On an ambiguous database error check whether the write committed.
      const [saved] = await sql`select id from studio_documents where id=${id}`;
      if (saved) return res.json({ ok: true });
      await del(blob.url);
      throw error;
    }
    return res.json({ ok: true });
  }
  if (body.action === 'notification-send') {
    if (!notificationsConfigured()) return fail('Az e-mail-küldés nincs bekötve.', 503);
    const subject = clean(body.subject, 140).replace(/[\r\n]/g, ' ');
    const message = clean(body.message, 3000);
    if (!subject || !message) return fail('Add meg a tárgyat és az üzenetet.');
    const error = await sendNotification(subject, message);
    return error ? fail(error, 502) : res.json({ ok: true });
  }
}

module.exports = { handle07, load07 };
