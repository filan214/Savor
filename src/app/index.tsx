import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ensureDay } from '@/db/queries';
import { useTheme } from '@/hooks/use-theme';
import { todayKey } from '@/lib/date';
import { hasCompletedOnboarding } from '@/lib/keys';

type Destination = { checking: true } | { checking: false; href: string };

/**
 * Entry route: gate onboarding, then land on today's thread (creating today's
 * `days` row if it doesn't exist yet).
 */
export default function Index() {
  const theme = useTheme();
  const [dest, setDest] = useState<Destination>({ checking: true });

  useEffect(() => {
    let active = true;
    (async () => {
      if (!(await hasCompletedOnboarding())) {
        if (active) setDest({ checking: false, href: '/onboarding' });
        return;
      }
      const key = todayKey();
      await ensureDay(key);
      if (active) setDest({ checking: false, href: `/day/${key}` });
    })();
    return () => {
      active = false;
    };
  }, []);

  if (dest.checking) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }

  return <Redirect href={dest.href as never} />;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
