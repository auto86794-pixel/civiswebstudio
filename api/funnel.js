const { neon } = require('@neondatabase/serverless');
const { recordFunnel } = require('../lib/funnel');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control','no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow','POST');
    return res.status(405).end();
  }
  if (req.headers.origin !== `https://${req.headers.host}`) return res.status(403).end();
  if (!/^application\/json(?:\s*;|$)/i.test(String(req.headers['content-type']||''))) return res.status(415).end();
  const body=req.body;
  if (!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==1
    || !['result_view','project_open'].includes(body.event)) return res.status(400).end();
  try {
    const database=process.env.DATABASE_URL||process.env.STORAGE_URL||process.env.STORAGE_DATABASE_URL;
    const ok=await recordFunnel(neon(database),body.event);
    return res.status(ok?204:503).end();
  } catch (_) {
    return res.status(503).end();
  }
};
