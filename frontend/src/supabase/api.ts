import { categories, dishes, type Dish, type MenuCategory } from '../data/menu';
import { db, unwrap, paymentFunction } from './data';
import {payWithRazorpay} from './razorpay';
export type Cart = Record<string, number>;
type CategoryRow=MenuCategory & {sort_order:number};
type DishRow=Omit<Dish,'categoryId'|'menuPage'> & {category_id:string;menu_page:number};
export async function loadMenu() {
 const [c,d]=await Promise.all([db().from('categories').select('*').order('sort_order'),db().from('dishes').select('*').eq('available',true).order('sort_order')]);
 const menu={categories:unwrap(c) as CategoryRow[],dishes:unwrap(d) as DishRow[]};
 if(!menu.categories.length||!menu.dishes.length)throw Error('The menu database is empty. Apply the database migrations and seed.');
 categories.splice(0,categories.length,...menu.categories.map(r=>({id:r.id,name:r.name,image:r.image,note:r.note})));
 dishes.splice(0,dishes.length,...menu.dishes.map(r=>({id:r.id,categoryId:r.category_id,name:r.name,price:Number(r.price),dietary:r.dietary,image:r.image,portion:r.portion||undefined,menuPage:r.menu_page})));
}
export async function placeOrder(cart:Cart,requestId:string) {
 const payment=await paymentFunction<{paid?:boolean;id:string;key:string;razorpayOrderId:string;amount:number;currency:string;email:string}>('checkout',{
  items:Object.entries(cart).filter(([,q])=>q>0).map(([dish_id,quantity])=>({dish_id,quantity})),requestId,
 });
 if(payment.paid)return payment.id;
 const confirmation=await payWithRazorpay(payment);
 const verified=await paymentFunction<{id:string;paid:boolean}>('verify',confirmation);
 if(!verified.paid)throw Error('Payment verification is pending. Check Account before retrying.');
 return verified.id;
}
export async function reserveTable(form:FormData) {
 const result=unwrap(await db().rpc('reserve_table',{
  p_name:String(form.get('name')||''),p_phone:String(form.get('phone')||''),p_guests:String(form.get('guests')||''),
  p_date:String(form.get('date')||''),p_time:String(form.get('time')||''),p_message:String(form.get('message')||''),p_request_id:String(form.get('request_id')),
 }));return String(result);
}
