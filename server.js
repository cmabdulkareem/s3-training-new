const express = require("express");
const multer = require("multer");
const { randomUUID } = require("crypto");

const {
    S3Client,
    PutObjectCommand,
    GetObjectCommand
} = require("@aws-sdk/client-s3");

const {
    getSignedUrl
} = require("@aws-sdk/s3-request-presigner");

require("dotenv").config();

const app = express();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024
    }
});

const s3 = new S3Client({
    region: process.env.AWS_REGION
});

const bucket = process.env.S3_BUCKET;

// Upload document
app.post(
    "/upload",
    upload.single("document"),
    async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({
                    message: "Please select a file"
                });
            }

            const allowedTypes = [
                "application/pdf",
                "image/jpeg",
                "image/png"
            ];

            if (!allowedTypes.includes(req.file.mimetype)) {
                return res.status(400).json({
                    message: "Unsupported file type"
                });
            }

            const key = `students/${randomUUID()}`;

            await s3.send(
                new PutObjectCommand({
                    Bucket: bucket,
                    Key: key,
                    Body: req.file.buffer,
                    ContentType: req.file.mimetype
                })
            );

            res.json({
                message: "Upload successful",
                key
            });

        } catch (error) {
            console.error(error);

            res.status(500).json({
                message: "Upload failed"
            });
        }
    }
);

// Generate temporary download URL
app.get("/download", async (req, res) => {
    try {
        const { key } = req.query;

        if (
            typeof key !== "string" ||
            !key.startsWith("students/") ||
            key.includes("..")
        ) {
            return res.status(400).json({
                message: "Invalid document key"
            });
        }

        const command = new GetObjectCommand({
            Bucket: bucket,
            Key: key
        });

        const url = await getSignedUrl(
            s3,
            command,
            { expiresIn: 300 }
        );

        res.json({ url });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Download URL generation failed"
        });
    }
});

app.listen(process.env.PORT || 3000, () => {
    console.log("Server running");
});