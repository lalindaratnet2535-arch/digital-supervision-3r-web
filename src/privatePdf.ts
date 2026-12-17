const pdfTypes=new Set(['','application/pdf','application/octet-stream','application/x-pdf'])
export async function validPdf(file:File){
 return file.size>=5&&file.size<=10*1024*1024&&pdfTypes.has(file.type.toLowerCase())&&(await file.slice(0,5).text())==='%PDF-'
}
// Some Windows pickers report a generic MIME type for real PDFs. Only call after validPdf.
export const pdfUploadBody=(file:File)=>file.slice(0,file.size,'application/pdf')
