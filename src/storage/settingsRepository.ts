import { getDatabase } from './db';
import { DEFAULT_SETTINGS, type AppSettings } from '../types/library';

const SETTINGS_KEY = 'app_settings_v1';

export async function loadSettings(): Promise<AppSettings> {
  try {
    const db = await getDatabase();
    const record = await db.get('settings', SETTINGS_KEY);
    if (!record || typeof record.value !== 'object' || !record.value) {
      return { ...DEFAULT_SETTINGS };
    }
    return { ...DEFAULT_SETTINGS, ...(record.value as Partial<AppSettings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getDatabase();
  await db.put('settings', { key: SETTINGS_KEY, value: settings });
}
