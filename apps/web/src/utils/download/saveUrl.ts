/** Has the browser save what is at the address, under the given name, as a tap on a download link does. */
export function saveUrl(href: string, fileName: string): void {
  const link = document.createElement("a");
  link.href = href;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
