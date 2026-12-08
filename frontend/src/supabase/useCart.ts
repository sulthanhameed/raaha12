import { useEffect, useRef, useState } from 'react';
import { useAuth } from './BackendProvider';
import {customerDb,unwrap} from './data';
import { supabase, errorMessage } from './client';
import type { Cart } from './api';
function guestCart(): Cart {
  try {
    const value = JSON.parse(localStorage.getItem('raaha-cart') || '{}');
    return Object.fromEntries(Object.entries(value).filter(([, q]) => Number.isInteger(q) && Number(q) > 0 && Number(q) <= 20)) as Cart;
  } catch { return {}; }
}
export function useCart() {
  const { user } = useAuth();
  const [cart, setCart] = useState<Cart>(guestCart);
  const [loadedFor, setLoadedFor] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState('');
  const sequence = useRef(Promise.resolve());
  useEffect(() => {
    let live = true;
    setError(''); setLoadedFor(undefined);
    if (!user || !supabase) { setCart(guestCart()); setLoadedFor(null); return; }
    const userId = user.id;
    sequence.current.then(async () => {
      try {
        const client=await customerDb(userId);
        const data=unwrap(await client.from('carts').select('items').eq('user_id',userId).maybeSingle());
        if(!live)return;
        setCart(data?.items||{});setLoadedFor(userId);
      }catch(e){if(live)setError(errorMessage(e));}
    });
    return () => { live = false; };
  }, [user?.id]);
  useEffect(() => {
    if (loadedFor !== (user?.id ?? null)) return;
    if (!user || !supabase) { localStorage.setItem('raaha-cart', JSON.stringify(cart)); return; }
    const userId=user.id;
    let live = true;
    const timer = setTimeout(() => {
      sequence.current = sequence.current.then(async () => {
        try {const client=await customerDb(userId);unwrap(await client.from('carts').upsert({user_id:userId,items:cart}));if(live)setError('');}
        catch(e){if(live)setError(errorMessage(e));}
      });
    }, 350);
    return () => { live = false; clearTimeout(timer); };
  }, [cart, loadedFor, user?.id]);
  return { cart: loadedFor === (user?.id ?? null) ? cart : {}, setCart, cartReady: loadedFor === (user?.id ?? null), cartError: error };
}
