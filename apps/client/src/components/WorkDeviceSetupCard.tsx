import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toErrorMessage } from '../lib/errors';
import { fetchHomes } from '../lib/homes';
import { pairHomeDisplay } from '../lib/shifts';
import { useBecomeWorkDevice } from './CheckInDisplaysCard';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Select } from './ui/select';

/**
 * Dashboard shortcut for pairing the device the manager is signed in on as a home's work device
 * (check-in screen), so they don't have to find the home's page first. Pairing links, the device
 * list and unpairing stay on the home page's "Work devices" card, linked from here.
 */
export function WorkDeviceSetupCard({ onClose }: { onClose: () => void }) {
  const [homeId, setHomeId] = useState('');
  const [name, setName] = useState('');
  const becomeWorkDevice = useBecomeWorkDevice();

  const homes = useQuery({ queryKey: ['homes', 'active'], queryFn: () => fetchHomes('active') });
  const pair = useMutation({
    mutationFn: () => pairHomeDisplay(homeId, name.trim()),
    onSuccess: becomeWorkDevice,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Set up a work device</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          Make the tablet or laptop you're using now the check-in screen for a home. You'll be
          signed out, and from then on it shows the code staff need to start a shift.
        </p>
        {homes.isError && (
          <p role="alert" className="text-sm font-medium text-destructive">
            Could not load homes.
          </p>
        )}
        {pair.isError && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {toErrorMessage(pair.error)}
          </p>
        )}
        <form
          className="flex flex-wrap items-end gap-2"
          aria-label="Set up a work device"
          onSubmit={(e) => {
            e.preventDefault();
            pair.mutate();
          }}
        >
          <div className="flex min-w-48 flex-1 flex-col gap-1.5">
            <Label htmlFor="work-device-home">Home</Label>
            <Select
              id="work-device-home"
              value={homeId}
              onChange={(e) => setHomeId(e.target.value)}
            >
              <option value="">Choose a home…</option>
              {(homes.data ?? []).map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex min-w-48 flex-1 flex-col gap-1.5">
            <Label htmlFor="work-device-name">Device name</Label>
            <Input
              id="work-device-name"
              value={name}
              maxLength={100}
              placeholder="e.g. Office tablet"
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={!homeId || !name.trim() || pair.isPending}>
            {pair.isPending ? 'Pairing…' : 'Make this a work device'}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </form>
        <p className="text-xs text-muted-foreground">
          To pair a different device with a link, or to unpair one, open{' '}
          {homeId ? (
            <Link to={`/homes/${homeId}`} className="text-primary hover:underline">
              that home's page
            </Link>
          ) : (
            <Link to="/homes" className="text-primary hover:underline">
              the home's page
            </Link>
          )}{' '}
          (Work devices).
        </p>
      </CardContent>
    </Card>
  );
}
