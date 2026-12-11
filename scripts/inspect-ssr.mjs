const html = await fetch("http://localhost:3000/").then((response) => response.text());
const dateTag = html.match(/<input[^>]*type="date"[^>]*>/);
console.log("dateTag", dateTag && dateTag[0]);
console.log("passed", (html.match(/Passed/g) || []).length);
console.log("tz", Intl.DateTimeFormat().resolvedOptions().timeZone, new Date().toString());
const options = [...html.matchAll(/<option[^>]*>[\s\S]*?<\/option>/g)].map((match) => match[0]);
console.log(options.slice(0, 20).join("\n"));
