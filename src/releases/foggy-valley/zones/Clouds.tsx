import { CloudSea } from '../../../kit';
import { height } from '../terrain';

/** Stop 13 and the way out: above the clouds. */
export default function Clouds() {
  return <CloudSea level={392} center={[1700, -2060]} bed={height} />;
}
