import { File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { openDatabaseAsync, backupDatabaseAsync, defaultDatabaseDirectory } from 'expo-sqlite';

// Copy the consistent SQLite snapshot including committed WAL transactions.
// Never migrate, deserialize, or share the original database file.
export async function rescueCopy() {
  if (!(await isAvailableAsync())) throw new Error('Sharing unavailable');
  const original = new File(defaultDatabaseDirectory.startsWith('/') ? 'file://' + defaultDatabaseDirectory : defaultDatabaseDirectory, 'pitchmate.db');
  if (!original.exists) throw new Error('No database');
  const file = new File(Paths.cache, 'pitchmate-recovery-' + Date.now() + '.db');
  try {
    const sourceDatabase = await openDatabaseAsync('pitchmate.db', { useNewConnection: true });
    try {
      const destDatabase = await openDatabaseAsync(file.name, {}, Paths.cache.uri.replace('file://', ''));
      try {
        await backupDatabaseAsync({ sourceDatabase, destDatabase });
      } finally {
        await destDatabase.closeAsync();
      }
    } finally {
      await sourceDatabase.closeAsync();
    }
    await shareAsync(file.uri, {
      mimeType: 'application/octet-stream',
      dialogTitle: 'Save your private PitchMate copy',
    });
  } finally {
    if (file.exists) file.delete();
  }
}
