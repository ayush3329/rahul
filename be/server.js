const express = require("express");
const nodemailer = require("nodemailer");
const cluster = require("cluster");
const os = require("os");
const fs = require("fs").promises;
const path = require("path");
const cors = require("cors");
require("dotenv").config();

const numCPUs = os.cpus().length;

// Your website URL to be injected into the email template
const YOUR_WEBSITE_URL = "https://www.zomato.com/india";

if (cluster.isPrimary) {
  console.log(`Primary ${process.pid} is running`);

  // Fork workers for each CPU core.
  for (let i = 0; i < numCPUs; i++) {
    cluster.fork();
  }

  cluster.on("exit", (worker, code, signal) => {
    console.log(`Worker ${worker.process.pid} died. Forking another one...`);
    cluster.fork();
  });
} else {
  // Worker processes share the same port.
  const app = express();
  const PORT = process.env.PORT || 3000;
  const corsOptions = {
  origin: ["http://127.0.0.1:5500", "http://localhost:5500"],
};
  app.use(cors(corsOptions));
  app.use(express.json());
  app.use(express.static("public")); // Serve the frontend

  // Setup Nodemailer transporter
  // IMPORTANT: Use environment variables for credentials!
  const transporter = nodemailer.createTransport({
    service: "gmail", // or any other email service
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS, // For Gmail, use an "App Password"
    },
  });

  // API endpoint to receive email list and send emails
  app.post("/send-emails", async (req, res) => {
    const { emails } = req.body;
    console.log("EMAILS ",emails)
    if (!emails || !Array.isArray(emails) || emails.length === 0) {
      return res
        .status(400)
        .json({ message: "Invalid or empty email list provided." });
    }

    console.log(
      `Worker ${process.pid} received a request to send ${emails.length} emails.`
    );

    try {
      // Read the HTML email template
      let htmlTemplate = await fs.readFile(
        path.join(__dirname, "/public/email-template.html"),
        "utf-8"
      );
      // Replace placeholder with the actual website URL
      htmlTemplate = htmlTemplate.replace(/{{WEBSITE_URL}}/g, YOUR_WEBSITE_URL);

      const emailPromises = emails.map((email) => {
        const mailOptions = {
          from: `"GANPAT BHOJAN-NALAY" <${process.env.EMAIL_USER}>`,
          to: email,
          subject: "A Special Invitation Just For You! 🎉",
          html: htmlTemplate,
        };
        return transporter.sendMail(mailOptions);
      });

      // Send all emails in parallel and wait for them to complete
      await Promise.all(emailPromises);

      res
        .status(200)
        .json({
          message: `Successfully sent emails to ${emails.length} users.`,
        });
    } catch (error) {
      console.error("Error sending emails:", error);
      res.status(500).json({ message: "Failed to send emails." });
    }
  });

  app.listen(PORT, () => {
    console.log(
      `Worker ${process.pid} started. Server listening on http://localhost:${PORT}`
    );
  });
}
