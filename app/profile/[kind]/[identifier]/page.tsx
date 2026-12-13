import { VantageAppShell } from '@/src/components/VantageAppShell';

export default async function ProfileDetailPage({
  params,
}: {
  params: Promise<{ kind: string; identifier: string }>;
}) {
  const { kind, identifier } = await params;
  return <VantageAppShell initialPath={`/profile/${kind}/${identifier}`} />;
}
