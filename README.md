# Тоног төхөөрөмжийн бүртгэл

Expo (React Native) апп. Нэг кодоос веб, iOS, Android хувилбар гарна. Өгөгдөл нь Supabase (Postgres) дээр.

## Эхлүүлэх
1. `npm install`
2. Supabase төсөл дээр `supabase/migrations/0001_init.sql`, дараа нь `supabase/seed.sql`-ийг ажиллуулна.
3. Байгууллагын код (жижиг үсгээр, таахад хэцүү) болон эхний админыг SQL-ээр нэмнэ:
   ```sql
   insert into org values (true, 'ЭЛ И ДИ ЭН ХХК', _hash('КОД'));
   insert into members (name, role, pin_hash)
     values ('НЭР', 'admin', extensions.crypt('ПИН', extensions.gen_salt('bf', 8)));
   ```
4. `.env.example`-ийг `.env` болгон хуулж Supabase-ийн URL, publishable key-г бичнэ.
5. `npm run build:web` нь `dist` хавтас гаргана. Түүнийг статик хостинг дээр байршуулна.

## Аюулгүй байдал
Хүснэгтүүд бүгд хаалттай. Апп зөвхөн `list_names`, `login`, `snapshot`, `take` зэрэг функцийг дуудна.
ПИН кодыг 5 удаа буруу оруулбал 15 минут түгжинэ.

## Шалгах
`npm run typecheck`, шинэ туршилтын сан дээр `DATABASE_URL=... npm test`.
