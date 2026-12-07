/** Keep all historical aliases in sync, including explicit removal. */
export function tournamentImagePatch(tour: any, kind: 'logo'|'cover', value: string|null) {
  const keys = kind === 'logo' ? ['logoDataUrl','logoUrl','avatarDataUrl'] : ['coverDataUrl','coverUrl','bannerDataUrl'];
  const fields = Object.fromEntries(keys.map(key=>[key,value]));
  return {...fields,identity:{...tour.identity,...fields}};
}
export function tournamentOrganizationPatch(org: {id:string;name:string;role:string}) {
  if(!org.id || !['owner','admin','manager'].includes(org.role)) throw new Error('Droits de gestion de cette organisation requis.');
  // Affiliation only: preserve the original competition scope, ownership and roster.
  return {hostOrganizationId:org.id,hostOrganizationName:org.name};
}
