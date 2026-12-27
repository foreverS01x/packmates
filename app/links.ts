export const tripApi="https://packmates-breezy-826.humorouskoi512.chatgpt.site/api/trip";
export const mainURL="https://packmates-breezy-826.humorouskoi512.chatgpt.site/";
export const pagesURL="https://forevers01x.github.io/packmates/";
export const backupURL:string="https://packmates-journey-b247b9b7.netlify.app/";
export const pagesReady=true;
export function inviteURL(url:string,hash:string){
  return url+"?join=1"+hash;
}
export function invitationKey(input:string){
  const raw=input.trim().split("#").pop()?.trim()??"";
  return raw.split(/[?#&\s，。；、！]/,1)[0].toLowerCase();
}
