import { PilotDetail } from '@/components/pilots/pilot-detail';
import { getPilot } from '@/lib/pilots/pilots';

export default function PilotPage() {
  return <PilotDetail pilot={getPilot('real-estate-follow-up')} />;
}
