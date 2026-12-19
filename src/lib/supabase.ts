import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project-id') &&
    !supabaseAnonKey.includes('your-supabase-anon-key')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

export async function uploadToStorage(
  folder: 'receipts' | 'photos' | 'documents' | 'agreements',
  file: File
): Promise<string> {
  if (!supabase) {
    // When running in local preview mode before Supabase keys are added,
    // convert to a compact data URL so preview workflows work seamlessly.
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  }

  const ext = file.name.split('.').pop() || 'bin';
  const filePath = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from('hbt-files').upload(filePath, file, {
    upsert: false,
  });
  if (error) {
    throw error;
  }

  const { data } = await supabase.storage.from('hbt-files').createSignedUrl(filePath, 60 * 60 * 24 * 7);
  return data?.signedUrl || filePath;
}
