begin;
create table if not exists cws_funnel_daily (
  metric_day date not null,
  event_type text not null check (event_type in ('result_view','project_open','lead_saved')),
  event_count bigint not null check (event_count > 0),
  primary key (metric_day, event_type)
);
commit;
