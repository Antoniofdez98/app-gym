import { PlatformScreen } from '@/components/platform-screen';
import { List, QueryState, Row, Section } from '@/components/ui';
import { ago } from '@/lib/platform';
import { usePlatformDocs } from '@/lib/queries';

export default function Docs() {
  const docs = usePlatformDocs();
  const sections = [...new Set(docs.data?.map((d) => d.section))];
  return (
    <PlatformScreen title="Documentación" onRefresh={docs.refetch}>
      <QueryState query={docs} empty="Todavía no hay ningún documento publicado." />
      {sections.map((section) => (
        <Section key={section} title={section}>
          <List>
            {docs.data!.filter((d) => d.section === section).map((d) => (
              <Row key={d.slug} title={d.title} detail={[d.description, `Actualizado ${ago(d.updated_at)}`].filter(Boolean).join(' ')}
                href={{ pathname: '/panel/docs/[slug]', params: { slug: d.slug } }} />
            ))}
          </List>
        </Section>
      ))}
    </PlatformScreen>
  );
}
