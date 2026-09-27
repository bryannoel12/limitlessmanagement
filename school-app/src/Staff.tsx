import { useEffect, useState } from "react";
import { api, StaffMember } from "./api";
import { EmptyState, PagedTable, PageHero, SectionCard } from "./ui";

export function StaffPage({ readOnly }: { readOnly: boolean }) {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [classLevels, setClassLevels] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    staff_number: "",
    first_name: "",
    last_name: "",
    gender: "Male",
    phone: "",
    role: "Teacher",
    class_level: "",
  });

  const load = () => api.listStaff().then(setStaff).catch(console.error);

  useEffect(() => {
    load();
    api.getStaffRoles().then((items) => {
      setRoles(items);
      if (items.length) setForm((f) => ({ ...f, role: items[2] || items[0] }));
    }).catch(console.error);
    api.getClassLevels().then(setClassLevels).catch(console.error);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const payload = {
        staff_number: form.staff_number,
        first_name: form.first_name,
        last_name: form.last_name,
        gender: form.gender,
        phone: form.phone || undefined,
        role: form.role,
        class_level: form.class_level || undefined,
      };
      if (editingId) await api.updateStaff({ id: editingId, ...payload });
      else await api.addStaff(payload);
      setShowForm(false);
      setEditingId(null);
      setForm((f) => ({ ...f, staff_number: "", first_name: "", last_name: "", phone: "", class_level: "" }));
      load();
    } catch (err) {
      setError(String(err));
    }
  };

  return (
    <>
      <PageHero
        eyebrow="People"
        title="Staff"
        lede="Manage teachers, roles, and class assignments in one clean register."
        actions={!readOnly ? (
          <button className="btn btn-gold" onClick={() => { setShowForm(!showForm); setEditingId(null); }}>
            {showForm ? "Close form" : "Add staff"}
          </button>
        ) : undefined}
      />
      {readOnly && <div className="alert error">Subscription expired — viewing only.</div>}
      {showForm && (
        <SectionCard title={editingId ? "Edit staff member" : "New staff member"} lede="Store the person, role, and optional class assignment.">
          {error && <div className="alert error">{error}</div>}
          <form onSubmit={submit}>
            <div className="form-grid">
              <div className="field"><label>Staff no.</label><input required value={form.staff_number} onChange={(e) => setForm({ ...form, staff_number: e.target.value })} /></div>
              <div className="field"><label>First name</label><input required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></div>
              <div className="field"><label>Last name</label><input required value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></div>
              <div className="field"><label>Gender</label><select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}><option>Male</option><option>Female</option></select></div>
              <div className="field"><label>Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              <div className="field"><label>Role</label><select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{roles.map((r) => <option key={r}>{r}</option>)}</select></div>
              <div className="field"><label>Class teacher of</label>
                <select value={form.class_level} onChange={(e) => setForm({ ...form, class_level: e.target.value })}>
                  <option value="">None</option>
                  {classLevels.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div className="actions"><button type="submit" className="btn">{editingId ? "Save changes" : "Save staff"}</button></div>
          </form>
        </SectionCard>
      )}
      <SectionCard title="Staff register" lede="Every staff member currently on this school computer.">
        <PagedTable
          headers={["Staff no.", "Name", "Role", "Class", "Phone", !readOnly ? "Action" : ""]}
          rows={staff.map((s) => [
            s.staff_number,
            `${s.first_name} ${s.last_name}`,
            s.role,
            s.class_level || "—",
            s.phone || "—",
            !readOnly ? (
              <button className="btn btn-secondary" onClick={() => {
                setEditingId(s.id);
                setShowForm(true);
                setForm({
                  staff_number: s.staff_number,
                  first_name: s.first_name,
                  last_name: s.last_name,
                  gender: s.gender,
                  phone: s.phone || "",
                  role: s.role,
                  class_level: s.class_level || "",
                });
              }}>Edit</button>
            ) : "",
          ])}
          empty={<EmptyState title="No staff yet" body="Add the first teacher or office user." />}
        />
      </SectionCard>
    </>
  );
}
