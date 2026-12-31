import { useState } from "react";
import { BatteryCharging, Plus, Sun, Wrench, Zap } from "lucide-react";
import { Button } from "../ui";

const CATALOGUE = [
  {
    category: "Inverters",
    icon: Zap,
    items: [
      { description: "1kVA Inverter" },
      { description: "2kVA Inverter" },
      { description: "3kVA Inverter" },
      { description: "5kVA Inverter" },
      { description: "7.5kVA Inverter" },
      { description: "10kVA Inverter" },
      { description: "15kVA Inverter" },
    ],
  },
  {
    category: "Solar Panels",
    icon: Sun,
    items: [
      { description: "200Wp Solar Panel" },
      { description: "300Wp Solar Panel" },
      { description: "400Wp Solar Panel" },
      { description: "500Wp Solar Panel" },
      { description: "550Wp Solar Panel" },
    ],
  },
  {
    category: "Batteries",
    icon: BatteryCharging,
    items: [
      { description: "100Ah/12V Lithium (LiFePO4) Battery" },
      { description: "100Ah/24V Lithium (LiFePO4) Battery" },
      { description: "100Ah/48V Lithium (LiFePO4) Battery" },
      { description: "200Ah/48V Lithium (LiFePO4) Battery" },
      { description: "100Ah Tubular Battery" },
      { description: "200Ah Tubular Battery" },
    ],
  },
  {
    category: "Extras & Labour",
    icon: Wrench,
    items: [
      { description: "Installation & Labour" },
      { description: "DC Cables & Connectors" },
      { description: "AC Distribution Board" },
      { description: "Mounting Structure (Roof)" },
      { description: "Mounting Structure (Ground)" },
      { description: "Surge Protection Device" },
      { description: "Cable Management & Conduit" },
      { description: "System Commissioning & Testing" },
      { description: "Extended Warranty Package" },
    ],
  },
];

export default function Catalogue({ onAdd, onCustom }) {
  const [category, setCategory] = useState(0);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="ui-title">Component catalogue</h2>
        <Button variant="secondary" onClick={onCustom}>
          <Plus size={15} />
          Custom item
        </Button>
      </div>
      <div
        role="group"
        aria-label="Component category"
        className="flex flex-wrap gap-2"
      >
        {CATALOGUE.map(({ category: label, icon: Icon }, i) => (
          <button
            key={label}
            aria-pressed={category === i}
            onClick={() => setCategory(i)}
            className="flex cursor-pointer items-center gap-2 rounded-lg bg-gray-50 px-3 py-2.5 text-xs font-medium aria-pressed:bg-teal-700 aria-pressed:text-white"
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {CATALOGUE[category].items.map(({ description }) => (
          <button
            key={description}
            onClick={() => onAdd(description)}
            className="flex cursor-pointer items-center gap-1 rounded-lg border border-gray-100 px-3 py-2.5 text-left text-xs hover:border-teal-600 hover:text-teal-700"
          >
            <Plus size={13} />
            {description}
          </button>
        ))}
      </div>
    </div>
  );
}
