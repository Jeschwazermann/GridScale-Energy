import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "../../components/installer/ui";

export default function PasswordField({ label = "Password", ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        label={label}
        type={visible ? "text" : "password"}
        required
        className="pr-12"
        {...props}
      />
      <button
        type="button"
        className="absolute top-7 right-0 grid size-11 cursor-pointer place-items-center text-gray-500"
        aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
        aria-pressed={visible}
        onClick={() => setVisible(!visible)}
      >
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}
