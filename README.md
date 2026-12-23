# Тоног төхөөрөмжийн бүртгэл

Expo (React Native) апп. Нэг кодоос веб, iOS, Android хувилбар гарна. Өгөгдөл нь Supabase (Postgres) дээр.

## Эхлүүлэх
1. `npm install`
2. Supabase төсөл дээр `supabase/migrations` доторх файлуудыг дарааллаар нь, дараа нь `supabase/seed.sql`-ийг ажиллуулна.
3. Байгууллагын код (жижиг үсгээр, таахад хэцүү) болон эхний админыг SQL-ээр нэмнэ:
   ```sql
   insert into org values (true, 'ЭЛ И ДИ ЭН ХХК', _hash('КОД'));
   insert into members (name, role, can_issue, pin_hash)
     values ('НЯРАВЫН НЭР', 'admin', true, extensions.crypt('ПИН', extensions.gen_salt('bf', 8)));
   ```
4. `.env.example`-ийг `.env` болгон хуулж Supabase-ийн URL, publishable key-г бичнэ.
5. `npm run build:web` нь `dist` хавтас гаргана. Түүнийг статик хостинг дээр байршуулна.

## Эрх
- Нярав (`can_issue`): төхөөрөмж гаргаж хүнд хариуцуулна, буцааж авна, буцаах өдрийг солино.
- Админ: агуулах, гаралтыг харж, төхөөрөмж ба ажилтны жагсаалтыг засна.
- Ажилтан: зөвхөн өөрийн хариуцсан зүйлийг харна.

## Аюулгүй байдал
Хүснэгтүүд бүгд хаалттай. Апп зөвхөн `list_names`, `login`, `snapshot`, `issue` зэрэг функцийг дуудна.
ПИН кодыг 5 удаа буруу оруулбал 15 минут түгжинэ.

## Шалгах
`npm run typecheck`, шинэ туршилтын сан дээр `DATABASE_URL=... npm test`.
