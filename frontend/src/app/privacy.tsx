import { Info } from '../components/Info';
import { privacy } from '../../../shared/policies';
export default function Page() {
  return <Info {...privacy} />;
}
