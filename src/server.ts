import express from "express";

const app = express();
const PORT = Number(process.env.PORT ?? 3000);

app.use(express.json());

app.get('/status',(req,res)=>{
    res.json({
        status: 'Da set up xong'
    });
});

app.listen(PORT, ()=>{
    console.log(`Server được tạo bởi nhóm phát triển VBEE AI PLATFORM và chạy tại http://localhost:${PORT}`);
});