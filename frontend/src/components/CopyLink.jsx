import { Button } from './Button.jsx';
import { useToast } from './Toast.jsx';

export function CopyLink({ url }) {
  const toast = useToast();
  const copy = () => navigator.clipboard.writeText(url).then(() => toast('Apply link copied.'), () => toast(`Copy this link: ${url}`));
  return <Button kind="secondary" onClick={copy}>Copy apply link</Button>;
}
