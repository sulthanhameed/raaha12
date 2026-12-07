export type Dietary = 'veg' | 'nonveg';

export type Dish = {
  id: string;
  categoryId: string;
  name: string;
  price: number;
  dietary: Dietary;
  image: string;
  portion?: string;
  menuPage: number;
};

export type MenuCategory = {
  id: string;
  name: string;
  image: string;
  note: string;
};

const foodImage = (name: string) => `/images/food/${name}.jpg`;

export const categories: MenuCategory[] = [
  { id: 'starters', name: 'Starters & Salads', image: foodImage('shawarma'), note: 'Begin with something good.' },
  { id: 'grills', name: 'BBQs & Grills', image: foodImage('legendary-bbq'), note: 'From the live coal grill.' },
  { id: 'arabian-rice', name: 'Arabian Rice', image: foodImage('chicken-mandi'), note: 'Aromatic rice & platters.' },
  { id: 'mains', name: 'Indian Mains', image: foodImage('butter-chicken'), note: 'Rich curries & classics.' },
  { id: 'biryani-breads', name: 'Biryani & Breads', image: foodImage('chicken-biryani'), note: 'Dum biryani & fresh naan.' },
  { id: 'burgers-wraps', name: 'Burgers & Wraps', image: foodImage('zinger-burger'), note: 'Crisp burgers, clubs & fries.' },
  { id: 'desserts', name: 'Desserts', image: foodImage('pistachio-kunafa'), note: 'Warm kunafa & royal sweets.' },
  { id: 'beverages', name: 'Beverages', image: foodImage('lime-mint'), note: 'Coolers, mojitos & coffee.' },
];

// Selected entries and single serving prices transcribed from the supplied May 2026 PDF menu.
export const dishes: Dish[] = [
  { id: 'shawarma-roll', categoryId: 'starters', name: 'Shawarma Roll', price: 130, dietary: 'nonveg', image: foodImage('shawarma'), portion: 'Kuboos', menuPage: 3 },
  { id: 'fattoush-salad', categoryId: 'starters', name: 'Fattoush Salad', price: 210, dietary: 'veg', image: foodImage('fattoush'), menuPage: 3 },
  { id: 'hummus', categoryId: 'starters', name: 'Hummus', price: 80, dietary: 'veg', image: foodImage('hummus'), portion: 'Small', menuPage: 3 },
  { id: 'chicken-hawaiian-salad', categoryId: 'starters', name: 'Chicken Hawaiian Salad', price: 255, dietary: 'nonveg', image: foodImage('chicken-salad'), menuPage: 3 },

  { id: 'legendary-bbq', categoryId: 'grills', name: 'Legendary BBQ', price: 190, dietary: 'nonveg', image: foodImage('legendary-bbq'), portion: '2 pieces', menuPage: 5 },
  { id: 'honey-chilli-bbq', categoryId: 'grills', name: 'Honey Chilli BBQ', price: 195, dietary: 'nonveg', image: foodImage('honey-bbq'), portion: '2 pieces', menuPage: 5 },
  { id: 'bbq-fish-boneless', categoryId: 'grills', name: 'BBQ Fish Boneless', price: 520, dietary: 'nonveg', image: foodImage('bbq-fish'), menuPage: 5 },
  { id: 'raaha-signature-bbq', categoryId: 'grills', name: 'Raaha Signature BBQ', price: 330, dietary: 'nonveg', image: foodImage('signature-bbq'), portion: '2 leg pieces', menuPage: 5 },

  { id: 'chicken-mandi', categoryId: 'arabian-rice', name: 'Chicken Mandi', price: 320, dietary: 'nonveg', image: foodImage('chicken-mandi'), portion: 'Quarter', menuPage: 12 },
  { id: 'chicken-alfaham-mandi', categoryId: 'arabian-rice', name: 'Chicken Al Faham Mandi', price: 360, dietary: 'nonveg', image: foodImage('alfaham-mandi'), portion: 'Quarter', menuPage: 12 },
  { id: 'kozi-dajaj', categoryId: 'arabian-rice', name: 'Kozi Dajaj', price: 320, dietary: 'nonveg', image: foodImage('kozi-dajaj'), menuPage: 12 },
  { id: 'mutton-mandi', categoryId: 'arabian-rice', name: 'Mutton Mandi', price: 450, dietary: 'nonveg', image: foodImage('mutton-mandi'), portion: 'Quarter', menuPage: 12 },

  { id: 'butter-chicken-masala', categoryId: 'mains', name: 'Butter Chicken Masala', price: 400, dietary: 'nonveg', image: foodImage('butter-chicken'), menuPage: 10 },
  { id: 'chicken-tikka-masala', categoryId: 'mains', name: 'Chicken Tikka Masala', price: 410, dietary: 'nonveg', image: foodImage('chicken-tikka-masala'), menuPage: 10 },
  { id: 'paneer-butter-masala', categoryId: 'mains', name: 'Paneer Butter Masala', price: 330, dietary: 'veg', image: foodImage('paneer-masala'), menuPage: 9 },
  { id: 'dal-tadka', categoryId: 'mains', name: 'Dal Tadka', price: 240, dietary: 'veg', image: foodImage('dal-tadka'), menuPage: 9 },

  { id: 'chicken-dum-biryani', categoryId: 'biryani-breads', name: 'Chicken Dum Biryani', price: 310, dietary: 'nonveg', image: foodImage('chicken-biryani'), menuPage: 11 },
  { id: 'mutton-dum-biryani', categoryId: 'biryani-breads', name: 'Mutton Dum Biryani', price: 400, dietary: 'nonveg', image: foodImage('mutton-biryani'), menuPage: 11 },
  { id: 'garlic-naan', categoryId: 'biryani-breads', name: 'Garlic Naan', price: 74, dietary: 'veg', image: foodImage('garlic-naan'), menuPage: 11 },
  { id: 'veg-biryani', categoryId: 'biryani-breads', name: 'Veg Biryani', price: 200, dietary: 'veg', image: foodImage('veg-biryani'), menuPage: 11 },

  { id: 'zinger-spicy-burger', categoryId: 'burgers-wraps', name: 'Zinger Spicy Burger', price: 209, dietary: 'nonveg', image: foodImage('zinger-burger'), menuPage: 12 },
  { id: 'chicken-club-sandwich', categoryId: 'burgers-wraps', name: 'Chicken Club Sandwich', price: 209, dietary: 'nonveg', image: foodImage('club-sandwich'), menuPage: 13 },
  { id: 'crispy-chicken-wrap', categoryId: 'burgers-wraps', name: 'Crispy Chicken Wrap', price: 189, dietary: 'nonveg', image: foodImage('chicken-wrap'), menuPage: 13 },
  { id: 'dynamite-cheese-fries', categoryId: 'burgers-wraps', name: 'Dynamite Cheese Fries', price: 199, dietary: 'veg', image: foodImage('loaded-fries'), menuPage: 13 },

  { id: 'classic-cream-kunafa', categoryId: 'desserts', name: 'Classic Cream Kunafa', price: 420, dietary: 'veg', image: foodImage('cream-kunafa'), menuPage: 15 },
  { id: 'pistachio-kunafa', categoryId: 'desserts', name: 'Pistachio Kunafa', price: 480, dietary: 'veg', image: foodImage('pistachio-kunafa'), menuPage: 15 },
  { id: 'shahi-tukda', categoryId: 'desserts', name: 'Shahi Tukda', price: 160, dietary: 'veg', image: foodImage('shahi-tukda'), menuPage: 17 },
  { id: 'raaha-signature-falooda', categoryId: 'desserts', name: 'Raaha Signature Falooda', price: 280, dietary: 'veg', image: foodImage('falooda'), menuPage: 17 },

  { id: 'raaha-signature-soda', categoryId: 'beverages', name: 'Raaha Signature Soda', price: 145, dietary: 'veg', image: foodImage('signature-soda'), menuPage: 14 },
  { id: 'lime-mint-soda', categoryId: 'beverages', name: 'Lime Mint Soda', price: 125, dietary: 'veg', image: foodImage('lime-mint'), menuPage: 14 },
  { id: 'virgin-mojito', categoryId: 'beverages', name: 'Virgin Mojito', price: 200, dietary: 'veg', image: foodImage('mojito'), menuPage: 14 },
  { id: 'cold-coffee', categoryId: 'beverages', name: 'Cold Coffee', price: 200, dietary: 'veg', image: foodImage('cold-coffee'), menuPage: 15 },
];

export const getCategory = (id: string) => categories.find((category) => category.id === id);
export const getDish = (id: string) => dishes.find((dish) => dish.id === id);
export const getCategoryDishes = (id: string) => dishes.filter((dish) => dish.categoryId === id);
export const formatPrice = (price: number) => `₹${price.toLocaleString('en-IN')}`;
