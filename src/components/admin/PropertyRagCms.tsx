'use client';

import { Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { LocalTipItem, UnitRecord } from '@/types/domain';

interface PropertyRagCmsProps {
  adminHeaders: Record<string, string>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function PropertyRagCms({
  adminHeaders,
  onNotice,
  onError,
}: PropertyRagCmsProps) {
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [receptionEmail, setReceptionEmail] = useState('');
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPassword, setWifiPassword] = useState('');
  const [parkingLevel, setParkingLevel] = useState('');
  const [parkingBay, setParkingBay] = useState('');
  const [parkingInstructions, setParkingInstructions] = useState('');
  const [houseRules, setHouseRules] = useState('');
  const [checkoutInstructions, setCheckoutInstructions] = useState('');
  const [localTips, setLocalTips] = useState<LocalTipItem[]>([]);

  const hydrateUnitForm = useCallback((unit: UnitRecord) => {
    setReceptionEmail(unit.receptionEmail);
    setWifiSsid(unit.wifiSsid ?? '');
    setWifiPassword(unit.wifiPassword ?? '');
    setParkingLevel(unit.parkingLevel ?? '');
    setParkingBay(unit.parkingBay ?? '');
    setParkingInstructions(unit.parkingInstructions ?? '');
    setHouseRules(unit.houseRules ?? '');
    setCheckoutInstructions(unit.checkoutInstructions ?? '');
    setLocalTips(unit.localTips ?? []);
  }, []);

  const loadUnits = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/units', { headers: adminHeaders });
      const json = (await res.json()) as {
        units?: UnitRecord[];
        error?: { message?: string };
      };
      if (!res.ok || !json.units) {
        throw new Error(json.error?.message || 'Failed to load units.');
      }
      setUnits(json.units);
      const first = json.units[0];
      if (first) {
        setSelectedId((prev) => prev || first.id);
        hydrateUnitForm(first);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to load units.');
    } finally {
      setLoading(false);
    }
  }, [adminHeaders, hydrateUnitForm, onError]);

  useEffect(() => {
    void loadUnits();
  }, [loadUnits]);

  async function handleSaveUnit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (!selectedId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/units/${encodeURIComponent(selectedId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...adminHeaders,
        },
        body: JSON.stringify({
          receptionEmail,
          wifiSsid: wifiSsid || null,
          wifiPassword: wifiPassword || null,
          parkingLevel: parkingLevel || null,
          parkingBay: parkingBay || null,
          parkingInstructions: parkingInstructions || null,
          houseRules: houseRules || null,
          checkoutInstructions: checkoutInstructions || null,
          localTips: localTips.filter((t) => t.name.trim().length > 1),
        }),
      });
      const json = (await res.json()) as {
        unit?: UnitRecord;
        error?: { message?: string };
      };
      if (!res.ok || !json.unit) {
        throw new Error(json.error?.message || 'Failed to save unit CMS.');
      }
      setUnits((prev) =>
        prev.map((u) => (u.id === json.unit!.id ? json.unit! : u))
      );
      onNotice(
        `Updated live RAG & property CMS for ${json.unit.name} — changes apply immediately to AI Concierge.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-[#B8860B]" />
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSaveUnit}
      className="space-y-5 rounded-3xl border border-[#E9DEC9] bg-white p-6 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE6D6] pb-4">
        <div>
          <h2 className="text-base font-bold text-[#1F1A14]">
            Property &amp; AI RAG Knowledge Base CMS
          </h2>
          <p className="text-xs text-[#665B4C]">
            Updates Wi-Fi credentials, reception email, house rules, checkout steps, and Dubai tips immediately for the AI Guest Concierge.
          </p>
        </div>

        <select
          value={selectedId}
          onChange={(e) => {
            setSelectedId(e.target.value);
            const found = units.find((u) => u.id === e.target.value);
            if (found) hydrateUnitForm(found);
          }}
          className="rounded-xl border border-[#DFC98E] bg-[#FBF8F3] px-3 py-2 text-xs font-semibold text-[#1F1A14]"
        >
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} ({u.detUnitCode ?? 'No DET'})
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label className="block text-xs font-semibold">Building Reception Email</label>
          <input
            type="email"
            required
            value={receptionEmail}
            onChange={(e) => setReceptionEmail(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold">Wi-Fi SSID</label>
          <input
            type="text"
            value={wifiSsid}
            onChange={(e) => setWifiSsid(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 font-mono text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold">Wi-Fi Password</label>
          <input
            type="text"
            value={wifiPassword}
            onChange={(e) => setWifiPassword(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 font-mono text-sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold">Parking Level</label>
          <input
            type="text"
            value={parkingLevel}
            onChange={(e) => setParkingLevel(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold">Parking Bay</label>
          <input
            type="text"
            value={parkingBay}
            onChange={(e) => setParkingBay(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold">Parking Instructions</label>
        <textarea
          rows={3}
          value={parkingInstructions}
          onChange={(e) => setParkingInstructions(e.target.value)}
          className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-xs leading-relaxed"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold">House Rules</label>
          <textarea
            rows={5}
            value={houseRules}
            onChange={(e) => setHouseRules(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-xs leading-relaxed"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold">Check-out Instructions</label>
          <textarea
            rows={5}
            value={checkoutInstructions}
            onChange={(e) => setCheckoutInstructions(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-xs leading-relaxed"
          />
        </div>
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold text-[#1F1A14]">
            Local Tips in Dubai ({localTips.length})
          </label>
          <button
            type="button"
            onClick={() =>
              setLocalTips((prev) => [
                ...prev,
                { category: 'Dining', name: '', distance: '5 min walk', note: '' },
              ])
            }
            className="inline-flex items-center gap-1 rounded-lg bg-[#F6ECCE] px-2.5 py-1 text-xs font-semibold text-[#7A5907]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Dubai Tip</span>
          </button>
        </div>

        <div className="space-y-2">
          {localTips.map((tip, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 gap-2 rounded-xl border border-[#EFE6D6] bg-[#FBF8F3] p-3 md:grid-cols-12"
            >
              <input
                type="text"
                placeholder="Category"
                value={tip.category}
                onChange={(e) =>
                  setLocalTips((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, category: e.target.value } : item
                    )
                  )
                }
                className="rounded-lg border border-[#E9DEC9] bg-white px-2.5 py-1.5 text-xs md:col-span-2"
              />
              <input
                type="text"
                placeholder="Place Name"
                value={tip.name}
                onChange={(e) =>
                  setLocalTips((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, name: e.target.value } : item
                    )
                  )
                }
                className="rounded-lg border border-[#E9DEC9] bg-white px-2.5 py-1.5 text-xs md:col-span-3"
              />
              <input
                type="text"
                placeholder="Distance"
                value={tip.distance}
                onChange={(e) =>
                  setLocalTips((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, distance: e.target.value } : item
                    )
                  )
                }
                className="rounded-lg border border-[#E9DEC9] bg-white px-2.5 py-1.5 text-xs md:col-span-2"
              />
              <input
                type="text"
                placeholder="Concierge Recommendation Note"
                value={tip.note}
                onChange={(e) =>
                  setLocalTips((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, note: e.target.value } : item
                    )
                  )
                }
                className="rounded-lg border border-[#E9DEC9] bg-white px-2.5 py-1.5 text-xs md:col-span-4"
              />
              <button
                type="button"
                onClick={() =>
                  setLocalTips((prev) => prev.filter((_, i) => i !== idx))
                }
                aria-label="Remove tip"
                className="flex items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-700 md:col-span-1"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:brightness-105 disabled:opacity-50"
      >
        <Save className="h-4 w-4" />
        <span>{saving ? 'Saving CMS...' : 'Publish Live Property & RAG Updates'}</span>
      </button>
    </form>
  );
}
