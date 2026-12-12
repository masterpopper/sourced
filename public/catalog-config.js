export const categories=[
 {name:'Shirts',art:'shirts',categoryImage:'category-images/shirts.webp'}, {name:'Hoodies',art:'hoodies',categoryImage:'category-images/hoodies.webp'},
 {name:'Shoes',art:'shoes',categoryImage:'category-images/shoes.webp'}, {name:'Pants',art:'pants',categoryImage:'category-images/pants.webp'},
 {name:'Jackets',art:'jackets',categoryImage:'category-images/jackets.webp'}, {name:'Fragrance clones',art:'fragrance',categoryImage:'category-images/fragrance.webp'},
 {name:'Electronics',art:'electronics',categoryImage:'category-images/electronics.webp'}, {name:'Accessories',art:'accessories',categoryImage:'category-images/accessories.webp'},
 {name:'Bags',art:'accessories',categoryImage:'category-images/bags.webp'}, {name:'Jerseys',art:'shirts',categoryImage:'category-images/jerseys.webp'},
 {name:'Jewelry',art:'accessories',categoryImage:'category-images/jewelry.webp'}, {name:'Kids & collectibles',art:'accessories',categoryImage:'category-images/collectibles.webp'},
 {name:'Sets',art:'shirts',categoryImage:'category-images/jerseys.webp',showThumbnail:false}
];
export const artFor=category=>'art/'+(categories.find(c=>c.name===category)?.art||'shirts')+'.svg';
