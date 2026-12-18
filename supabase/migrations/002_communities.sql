update public.remade_state set data=jsonb_set(data,'{items}',coalesce((select jsonb_agg('{"community":"hardware","extra":""}'::jsonb || item order by ord) from jsonb_array_elements(data->'items') with ordinality as t(item,ord)),'[]'::jsonb)), version=version+1
where exists(select 1 from jsonb_array_elements(data->'items') item where not item ? 'community');
