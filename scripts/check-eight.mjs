const d = new Date();
d.setDate(d.getDate() + 1);
const p = (n) => String(n).padStart(2, "0");
const date = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
for (const time of ["12:00", "18:00"]) {
  const res = await fetch(`http://localhost:3000/api/v1/tables/available?date=${date}&time=${time}&guests=8`);
  const data = await res.json();
  console.log(time, data.recommended?.number, data.recommended?.capacity, data.message);
}
