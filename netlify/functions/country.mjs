export const config={path:'/api/country'}
export default async function country(request,context){
 const code=context.geo?.country?.code
 return Response.json({country:/^[A-Z]{2}$/.test(code)?code:null},{headers:{'Cache-Control':'private, no-store'}})
}
