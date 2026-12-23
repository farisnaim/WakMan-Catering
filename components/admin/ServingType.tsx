export default function ServingType({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="sm:col-span-2">
      <label
        htmlFor="servingType"
        className="block text-xs font-bold text-slate-700 mb-1"
      >
        MAJLIS | PROGRAM
      </label>
      <input
        id="servingType"
        list="servingTypes"
        maxLength={120}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Pilih atau taip majlis | program"
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
      />
      <datalist id="servingTypes">
        {[
          "Bufet",
          "Pek Bungkus",
          "Hidang Bermeja",
          "Bufet dan Pek Bungkus",
        ].map((type) => (
          <option key={type} value={type} />
        ))}
      </datalist>
    </div>
  );
}
