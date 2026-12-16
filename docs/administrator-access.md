# Pentadbiran Wak Man Catering

Gunakan /dashboard untuk log masuk. Pemilik boleh membuka **Pengurusan pentadbir** untuk menjemput ahli pasukan. Pilih modul dan kebenaran sebelum menghantar jemputan. Tanpa kebenaran, pentadbir hanya boleh membuka profil sendiri.

## Jemputan dan akses

1. Masukkan nama dan e-mel penerima. Semak alamat dengan pemilik akaun.
2. Pilih **Hantar jemputan**. Supabase menghantar pautan pengesahan atau pautan log masuk untuk akaun sedia ada. Rekod jemputan sah 24 jam. Pautan e-mel mengikut tempoh Supabase dan boleh tamat lebih awal.
3. Penerima membuka pautan /dashboard, menetapkan kata laluan sekurang-kurangnya 12 aksara dan log masuk semula. Jika akaun pelanggan turut menggunakan e-mel itu, kedua-duanya berkongsi satu kata laluan Supabase.
4. Jika e-mel gagal, pilih **Hantar semula** selepas had masa SMTP. Jangan hantar pautan kepada orang lain.
5. Gunakan **Nyahaktif** untuk membatalkan akses pentadbir dan sesi akaun itu pada semua peranti. Semakan pangkalan data berkuat kuasa serta-merta. Halaman terbuka menyemak semula apabila mendapat fokus atau setiap 15 saat. Nyahaktif tidak memadam data pelanggan.

## Kebenaran dan arkib

- Paparan tempahan termasuk harga dan butiran sebut harga. Kalendar dan Kanban menggunakan rekod tempahan. Akses edit Kanban juga memberi akses edit tempahan. Untuk menukar pertanyaan, beri akses cipta dan edit tempahan, cipta sebut harga dan akses pelanggan yang diperlukan.
- Laporan kewangan diasingkan daripada harga pada dokumen operasi. Eksport CSV menggunakan sen. Sumbangan ialah hasil selepas kos majlis yang disahkan, sebelum overhed.
- Pembayaran dan resit berkongsi satu lejar. Gunakan bayaran balik untuk membetulkan pembayaran. Arkib tidak memadam transaksi, membatalkan tempahan atau melepaskan kapasiti.
- Hanya pemilik boleh memulihkan rekod. Jana semula pautan tetamu selepas pemulihan. Arkib pelanggan tidak mengarkibkan semua invois dan tempahan secara automatik.
- **Log aktiviti** menunjukkan perubahan, pelaku, masa Malaysia dan status penghantaran. Laporan log masuk gagal datang daripada borang pelayar dan dihadkan kepada satu setiap akaun bagi setiap 10 minit. Ia bukan bukti identiti pelaku.

## Deployment

Apply supabase/wm_upgrade.sql first on a fresh installation and supabase/wm_staff.sql last. Reapply the staff migration if the base upgrade is rerun. Production requires pg_net for outgoing alerts. The deployment uses the existing Telegram group and Gmail server credentials for owner alerts. Supabase Auth handles invitations separately. The alert endpoint accepts one-use delivery tickets only. Check the activity log for failed or pending dispatches. No automatic retries are configured. Local development uses an isolated inbox and does not dispatch production alerts.
