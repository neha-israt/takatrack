import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config();

const url = process.env.VITE_SUPABASE_URL || '';
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
const sb = createClient(url, key);

async function test() {
  const { error } = await sb.rpc('transfer_funds', {});
  console.log("RPC ERROR:", error);
}
test();
