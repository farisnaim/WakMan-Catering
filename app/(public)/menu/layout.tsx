export const metadata = {
  alternates: { canonical: "/menu" },
  title: "Pakej dan harga",
  description:
    "Bandingkan menu, kira harga mengikut bilangan tetamu dan minta sebut harga.",
  openGraph: {
    title: "Pakej dan harga · Wak Man Catering",
    description:
      "Bandingkan menu, kira harga mengikut bilangan tetamu dan minta sebut harga.",
    images: ["/icon.png"],
  },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
