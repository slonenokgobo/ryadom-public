// Display names travel URL-encoded in headers, never in a public profile URL.
export function username(value){
 const name=value.normalize('NFKC').trim().toLowerCase()
 if(!/^[\p{L}\p{N}][\p{L}\p{M}\p{N}_-]{2,23}$/u.test(name))return ''
 return name
}
export const labels={
 en:['Unique username','Choose a different username. This one is taken.','Use 3–24 letters, numbers, _ or -. Start with a letter or number.'],
 ru:['Уникальное имя пользователя','Это имя уже занято. Выберите другое.','От 3 до 24 символов. Буквы, цифры, _ и -. Начните с буквы или цифры.'],
 es:['Nombre de usuario único','Este nombre ya está ocupado.','De 3 a 24 caracteres. Letras, números, _ y -.'],
 fr:['Nom d’utilisateur unique','Ce nom est déjà pris.','3 à 24 caractères. Lettres, chiffres, _ et -.'],
 de:['Eindeutiger Benutzername','Dieser Name ist bereits vergeben.','3–24 Zeichen. Buchstaben, Zahlen, _ und -.'],
 pt:['Nome de utilizador único','Este nome já está em uso.','3 a 24 caracteres. Letras, números, _ e -.'],
 it:['Nome utente univoco','Questo nome è già in uso.','Da 3 a 24 caratteri. Lettere, numeri, _ e -.'],
 nl:['Unieke gebruikersnaam','Deze naam is al in gebruik.','3–24 tekens. Letters, cijfers, _ en -.'],
 zh:['唯一用户名','该用户名已被使用。','3 到 24 个字符。可使用字母、数字、_ 和 -。'],
 ja:['ユーザー名','この名前は既に使われています。','3〜24文字の文字、数字、_、- が使えます。'],
 ko:['사용자 이름','이미 사용 중인 이름입니다.','문자, 숫자, _, - 등 3~24자'],
 no:['Unikt brukernavn','Navnet er allerede i bruk.','3–24 tegn. Bokstaver, tall, _ og -.'],
 pl:['Unikalna nazwa użytkownika','Ta nazwa jest już zajęta.','3–24 znaki. Litery, cyfry, _ i -.'],
 sv:['Unikt användarnamn','Namnet är upptaget.','3–24 tecken. Bokstäver, siffror, _ och -.'],
 tr:['Benzersiz kullanıcı adı','Bu ad zaten kullanılıyor.','3–24 karakter. Harf, rakam, _ ve -.'],
 ar:['اسم مستخدم فريد','هذا الاسم مستخدم بالفعل.','من 3 إلى 24 حرفًا أو رقمًا مع السماح بالرمزين _ و -.'],
 hi:['अद्वितीय उपयोगकर्ता नाम','यह नाम पहले से लिया गया है।','3–24 अक्षर, अंक, _ या - का उपयोग करें।']
}
