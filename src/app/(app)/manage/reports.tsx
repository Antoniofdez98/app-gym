import { router } from 'expo-router';
import { View } from 'react-native';

import { Avatar, Button, Card, confirm, Empty, ErrorNotice, QueryState, Screen, styles, toast, Txt } from '@/components/ui';
import { useGym } from '@/lib/auth';
import { reasonLabel } from '@/lib/content-reports';
import { compactDate, today } from '@/lib/format';
import { api, useAction, useReports, type ContentReport } from '@/lib/queries';

/** Lo que los socios denuncian de otros socios. Lo que se denuncia del centro lo revisa la plataforma. */
export default function Reports() {
  const reports = useReports();
  return (
    <Screen sub title="Denuncias" onRefresh={reports.refetch}>
      <Txt tone="muted">Mira cada una cuanto antes. Puedes quitar la foto o, en la ficha, bloquear el acceso. A quien denuncia no se le nombra.</Txt>
      <QueryState query={reports} />
      {reports.data?.length === 0 && <Empty>No hay ninguna por revisar.</Empty>}
      {reports.data?.map((r) => <ReportCard key={r.id} report={r} />)}
    </Screen>
  );
}

function ReportCard({ report: r }: { report: ContentReport }) {
  const { timezone } = useGym();
  const removePhoto = useAction(api.setPhoto);
  const resolve = useAction(api.resolveReport);
  return (
    <Card>
      <View style={styles.row}>
        <Avatar name={r.full_name} photo={r.photo} size={52} />
        <View style={{ flex: 1 }}>
          <Txt variant="strong">{r.full_name}</Txt>
          <Txt variant="small" tone="muted">{`${reasonLabel(r.reason)}, ${compactDate(today(timezone, new Date(r.created_at)), today(timezone))}`}</Txt>
        </View>
      </View>
      {!!r.details && <Txt>{r.details}</Txt>}
      {r.changed && (
        <Txt variant="small" tone="warning">
          {r.content === r.full_name ? 'Su foto ha cambiado desde la denuncia.' : `Ha cambiado desde la denuncia: entonces se llamaba «${r.content}».`}
        </Txt>
      )}
      <ErrorNotice error={removePhoto.error ?? resolve.error} />
      <View style={styles.wrap}>
        <Button small title="Revisada" label={`Marcar como revisada la denuncia de ${r.full_name}`} busy={resolve.isPending}
          onPress={() => resolve.mutate(r.id, { onSuccess: () => toast('Denuncia revisada') })} />
        <Button small kind="secondary" title="Ver ficha" label={`Ver la ficha de ${r.full_name}`}
          onPress={() => router.push({ pathname: '/manage/member/[id]', params: { id: r.profile_id } })} />
        {r.photo && (
          <Button small kind="secondary" title="Quitar su foto" label={`Quitar la foto de ${r.full_name}`} busy={removePhoto.isPending}
            onPress={() => confirm(`¿Quitar la foto de ${r.full_name}?`, 'Se quita en todos sus centros. Podrá poner otra cuando quiera.', 'Quitar foto',
              () => removePhoto.mutate({ profile: r.profile_id, image: null }, { onSuccess: () => toast('Foto quitada') }))} />
        )}
      </View>
    </Card>
  );
}
