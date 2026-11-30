import { Download } from 'lucide-react';
import { useInstallPrompt } from '../lib/install-prompt';
import { Button } from './ui/button';

/**
 * "Install app" button. It only renders when the browser offers installation, so it doubles as
 * a check: on a tablet where it never appears, Chrome can't install apps there (usually because
 * the device has no Google Play services).
 */
export default function InstallAppButton({
  className,
  compact = false,
}: {
  className?: string;
  /** Hide the label below `sm`, leaving the icon (for the crowded top bar on phones). */
  compact?: boolean;
}) {
  const { canInstall, install } = useInstallPrompt();
  if (!canInstall) return null;

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={className}
      aria-label="Install app"
      onClick={() => void install()}
    >
      <Download className="size-4" />
      <span className={compact ? 'hidden sm:inline' : undefined}>Install app</span>
    </Button>
  );
}
