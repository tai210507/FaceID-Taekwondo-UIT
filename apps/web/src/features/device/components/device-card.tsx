import { Button } from "@workspace/ui/components/button";
import { Label } from "@workspace/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { Slider } from "@workspace/ui/components/slider";
import { Switch } from "@workspace/ui/components/switch";
import { Field, FieldLabel, FieldDescription } from "@workspace/ui/components/field";
import { useEffect, useState } from "react";
import { useTranslations } from "use-intl";

import { Panel, PanelHeader } from "@/components/panel";
import { DEFAULT_SETTINGS, useDeviceSettings, type DeviceSettings } from "@/lib/device-settings";
import { T, type MessageKey } from "@/lib/i18n";

// Ranges match the clamps in parseSettings.
const DEVICE_FIELDS: {
  key: Exclude<keyof DeviceSettings, "cameraId" | "markOnRegister">;
  label: MessageKey;
  hint: MessageKey;
  min: number;
  max: number;
  step: number;
}[] = [
  {
    key: "threshold",
    label: "settings_page.threshold",
    hint: "settings_page.threshold_hint",
    min: 0.3,
    max: 0.9,
    step: 0.01,
  },
  {
    key: "margin",
    label: "settings_page.margin",
    hint: "settings_page.margin_hint",
    min: 0,
    max: 0.3,
    step: 0.01,
  },
  {
    key: "framesRequired",
    label: "settings_page.frames",
    hint: "settings_page.frames_hint",
    min: 1,
    max: 15,
    step: 1,
  },
  {
    key: "aiFps",
    label: "settings_page.ai_fps",
    hint: "settings_page.ai_fps_hint",
    min: 3,
    max: 15,
    step: 1,
  },
];

export function DeviceCard() {
  const [settings, update] = useDeviceSettings();
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const t = useTranslations("general");

  useEffect(() => {
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((devices) => setCameras(devices.filter((d) => d.kind === "videoinput")))
      .catch(() => setCameras([]));
  }, []);

  const cameraItems = [
    { value: "", label: t("settings_page.system_default") },
    // Before camera permission is granted, devices report no ID and can't be told apart from the default.
    ...cameras
      .filter((camera) => camera.deviceId)
      .map((camera, i) => ({
        value: camera.deviceId,
        label: camera.label || `Camera ${i + 1}`,
      })),
  ];

  return (
    <Panel>
      <PanelHeader
        title={<T k="settings_page.this_device" />}
        description={<T k="settings_page.this_device_description" />}
      />
      <div className="space-y-4 p-4">
        <div className="space-y-2">
          <Label id="camera-label">Camera</Label>
          <Select
            items={cameraItems}
            value={settings.cameraId ?? ""}
            onValueChange={(cameraId) => update({ cameraId: cameraId || null })}
          >
            <SelectTrigger aria-labelledby="camera-label" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {cameraItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Field className="grid grid-cols-4">
          <div className="space-y-1 col-span-3">
            <FieldLabel className="leading-none font-medium">
              <T k="settings_page.mark_on_register" />
            </FieldLabel>
            <FieldDescription className="text-balance text-muted-foreground">
              <T k="settings_page.mark_on_register_hint" />
            </FieldDescription>
          </div>
          <Switch
            className="col-span-1 ml-auto"
            checked={settings.markOnRegister}
            onCheckedChange={(markOnRegister) => update({ markOnRegister })}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {DEVICE_FIELDS.map(({ key, ...field }) => (
            <DeviceSlider
              key={key}
              {...field}
              id={key}
              value={settings[key]}
              onChange={(value) => update({ [key]: value })}
            />
          ))}
        </div>
        <Button variant="outline" onClick={() => update(DEFAULT_SETTINGS)}>
          <T k="settings_page.restore_defaults" />
        </Button>
      </div>
    </Panel>
  );
}

function DeviceSlider({
  id,
  label,
  hint,
  min,
  max,
  step,
  value,
  onChange,
}: Omit<(typeof DEVICE_FIELDS)[number], "key"> & {
  id: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const decimals = step < 1 ? 2 : 0;

  return (
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <Label id={`${id}-label`}>
          <T k={label} />
        </Label>
        <output htmlFor={id} className="text-sm font-medium tabular-nums">
          {value.toFixed(decimals)}
        </output>
      </div>
      <Slider
        id={id}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-hint`}
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={(next) => onChange(Array.isArray(next) ? next[0]! : next)}
      />
      <p id={`${id}-hint`} className="flex justify-between gap-3 text-xs text-muted-foreground">
        <span>
          <T k={hint} />
        </span>
        <span className="shrink-0 tabular-nums">
          {min.toFixed(decimals)}–{max.toFixed(decimals)}
        </span>
      </p>
    </div>
  );
}
