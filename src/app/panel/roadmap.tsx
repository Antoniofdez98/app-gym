import { useState } from 'react';
import { View } from 'react-native';

import { PlatformScreen } from '@/components/platform-screen';
import { Choice, List, QueryState, Row, Section, Txt } from '@/components/ui';
import { ago, roadmapLabels, type RoadmapItem, type RoadmapStatus } from '@/lib/platform';
import { useRoadmap } from '@/lib/queries';
import { fonts, useColors } from '@/theme';

/** Lo hecho, lo que viene y lo que espera algo de quien lleva la plataforma. */
export default function Roadmap() {
  const roadmap = useRoadmap();
  const [status, setStatus] = useState<RoadmapStatus | null>(null);
  const items = roadmap.data ?? [];
  const count = (s: RoadmapStatus) => items.filter((i) => i.status === s).length;
  const used = (Object.keys(roadmapLabels) as RoadmapStatus[]).filter(count);
  const shown = items.filter((i) => !status || i.status === status);
  const phases = [...new Set(shown.map((i) => i.phase))];
  const latest = items.map((i) => i.updated_at).sort().at(-1);
  return (
    <PlatformScreen title="Roadmap" onRefresh={roadmap.refetch}>
      <QueryState query={roadmap} empty="Todavía no hay ningún punto." />
      {items.length > 0 && (
        <View style={{ gap: 10 }}>
          <Choice label="Estado" hideLabel value={status} onChange={setStatus}
            options={[{ value: null, label: `Todo (${items.length})` }, ...used.map((s) => ({ value: s, label: `${roadmapLabels[s]} (${count(s)})` }))]} />
          <Txt variant="small" tone="muted">{`Último cambio ${ago(latest!)}`}</Txt>
        </View>
      )}
      {phases.map((phase) => (
        <Section key={phase} title={phase}>
          <List>
            {shown.filter((i) => i.phase === phase).map((i) => (
              <Row key={i.title} title={i.title} detail={i.detail} right={<Status status={i.status} />} />
            ))}
          </List>
        </Section>
      ))}
    </PlatformScreen>
  );
}

function Status({ status }: { status: RoadmapItem['status'] }) {
  const colors = useColors();
  const [background, color] = {
    waiting: [colors.warningSoft, colors.warning],
    doing: [colors.primary, colors.onPrimary],
    todo: [colors.sunken, colors.text],
    idea: [colors.background, colors.muted],
    done: [colors.successSoft, colors.success],
    discarded: [colors.background, colors.muted],
  }[status];
  return (
    <View style={{ borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: background }}>
      <Txt variant="small" style={{ fontSize: 13, lineHeight: 17, fontFamily: fonts.semibold, color }}>{roadmapLabels[status]}</Txt>
    </View>
  );
}
