export async function validPdf(file:File){
 return file.size>=5&&file.size<=10*1024*1024&&(!file.type||file.type==='application/pdf')&&(await file.slice(0,5).text())==='%PDF-'
}
