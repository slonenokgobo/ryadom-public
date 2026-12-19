// Display names travel URL-encoded in headers, never in a public profile URL.
export function username(value){
 const name=value.normalize('NFKC').trim().toLowerCase()
 if(!/^[\p{L}\p{N}][\p{L}\p{M}\p{N}_-]{2,23}$/u.test(name))return ''
 return name
}
export const labels={ru:["Уникальное имя пользователя","Это имя уже занято. Выберите другое.","От 3 до 24 символов. Буквы, цифры, _ и -. Начните с буквы или цифры."]}
