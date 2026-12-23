-- Los seis colores de las actividades se suavizan con el estilo de Barzen. Las que ya existen pasan al suyo.
update public.class_types t set color = c.new
from (values
  ('#2457D6', '#3B66D0'),
  ('#D5282F', '#C2503A'),
  ('#2E8B4F', '#2F7F5F'),
  ('#E0A100', '#E5A43C'),
  ('#7A3FC2', '#7B4C9C'),
  ('#6B7280', '#66718A')
) as c (old, new)
where upper(t.color) = c.old;
