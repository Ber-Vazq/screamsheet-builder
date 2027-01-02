-- Read only. Change both dates to the UTC reporting window (end excluded).
-- For SQLite replace reach_private.handout_reach with handout_reach.
with totals as (
  select source, place,
    sum(case when action = 'guide' then hits else 0 end) as guides,
    sum(case when action = 'open' then hits else 0 end) as opens,
    sum(case when action = 'export' then hits else 0 end) as exports,
    sum(case when action = 'copy' then hits else 0 end) as copies,
    sum(finishes) as finishes,
    sum(firsts) as firsts
  from reach_private.handout_reach
  where day >= '2027-01-04' and day < '2027-01-11'
  group by source, place
)
select source, place, guides, opens, exports, copies, finishes, firsts,
  case when place <> 'workspace' and opens > 0
       then round(100.0 * finishes / opens, 1) end as finish_pct
from totals
order by finishes desc, opens desc, source, place;
