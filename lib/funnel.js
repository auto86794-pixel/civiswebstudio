const EVENTS = new Set(['result_view','project_open','lead_saved']);
async function withinTime(query) {
  let timer;
  try {
    return await Promise.race([
      query,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Funnel query timed out')), 1500);
      })
    ]);
  } finally { clearTimeout(timer); }
}
async function recordFunnel(sql, event) {
  if (!EVENTS.has(event)) return false;
  try {
    await withinTime(sql`insert into cws_funnel_daily(metric_day,event_type,event_count)
      values((current_timestamp at time zone 'Europe/Budapest')::date,${event},1)
      on conflict (metric_day,event_type)
      do update set event_count=cws_funnel_daily.event_count+1`);
    return true;
  } catch (error) {
    if (error?.code !== '42P01') console.error('Funnel counter unavailable');
    return false;
  }
}
async function loadFunnel(sql) {
  try {
    const rows = await withinTime(sql`select event_type,sum(event_count) as total
      from cws_funnel_daily
      where metric_day between (current_timestamp at time zone 'Europe/Budapest')::date - 29
        and (current_timestamp at time zone 'Europe/Budapest')::date
      group by event_type`);
    const counts = { result_view:0, project_open:0, lead_saved:0 };
    for (const row of rows) if (EVENTS.has(row.event_type)) counts[row.event_type]=Number(row.total);
    return { available:true, counts };
  } catch (error) {
    if (error?.code !== '42P01') console.error('Funnel counts unavailable');
    return { available:false, migrationRequired:error?.code==='42P01' };
  }
}
module.exports = { recordFunnel, loadFunnel };
