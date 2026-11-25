/**
 * Pembungkus halaman modul pengaturan. Shell sidebar & topbar dikelola oleh
 * persistent layout `AppLayout` di `app.jsx`, jadi layout ini hanya menjaga
 * lebar dan jarak konten agar seragam di tiap modul.
 */
export default function SettingsLayout({ children }) {
    return (
        <div className="flex-1 px-4 py-4 sm:px-8 sm:py-6">
            <div className="mx-auto w-full max-w-7xl">
                {children}
            </div>
        </div>
    );
}
