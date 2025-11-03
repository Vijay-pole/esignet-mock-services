import { useState } from "react";
import { OpenID4VPVerification, QRCodeVerification } from "@mosip/react-inji-verify-sdk";

export default function InjiVerifyPage() {
  const [vpData, setVpData] = useState(null);
  const [activeTab, setActiveTab] = useState("upload");
  const [showScanner, setShowScanner] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [credentialType, setCredentialType] = useState("");
  const [vpError, setVpError] = useState(null);

  const presentationDefinition = {
      id: "c4822b58-7fb4-454e-b827-f8758fe27f9a",
      purpose: "Relying party is requesting your digital ID for Self-Authentication",
      format: { ldp_vc: { proof_type: ["Ed25519Signature2020"] } },
      input_descriptors: [
        {
          id: "id card credential",
          format: { ldp_vc: { proof_type: ["Ed25519Signature2020"] } },
          constraints: {
            fields: [{ path: ["$.type"], filter: { type: "object", pattern: "LifeInsuranceCredential" } }],
          },
        },
        {
          id: "id card credential",
          format: { ldp_vc: { proof_type: ["Ed25519Signature2020"] } },
          constraints: {
            fields: [{ path: ["$.type"], filter: { type: "object", pattern: "InsuranceCredential" } }],
          },
        },
      ],
    responseUri: "https://injiverify.dst-dev.mosip.net/vp-submission/direct-post",
  };

  // Clear previous results function
  const clearPreviousResults = () => {
    setVpData(null);
    setVerificationStatus(null);
    setCredentialType("");
    setVpError(null); // Clear VP error
  };

  // UPDATED: Better QR validation that accepts any credential
  const validateQRCode = (qrData) => {
    console.log("🔍 Validating QR Code Data...");

    if (!qrData) {
      console.error("❌ QR data is null or undefined");
      return false;
    }

    // Check for common credential structures
    const validStructures = [
      'credentialSubject',
      'verifiableCredential',
      'verifiablePresentation',
      'vc',
      'type',
      'issuer'
    ];

    const hasValidStructure = validStructures.some(key =>
      qrData[key] !== undefined ||
      (Array.isArray(qrData) && qrData[0] && qrData[0][key] !== undefined)
    );

    if (!hasValidStructure) {
      console.error("❌ QR code missing required credential structure");
      console.log("Available keys:", Object.keys(qrData));
      return false;
    }

    console.log("✅ QR code structure is valid");
    return true;
  };

  // UPDATED: Detect credential type and extract data
  const detectCredentialType = (credentialData) => {
    if (!credentialData) return "Unknown";

    // Check for Farmer Credential fields
    const farmerFields = ['farmerID', 'landArea', 'primaryCropType', 'landOwnershipType'];
    const hasFarmerFields = farmerFields.some(field => credentialData[field] !== undefined);

    if (hasFarmerFields) return "Farmer";

    // Check for Insurance Credential fields
    const insuranceFields = ['policyNumber', 'policyName', 'policyIssuedOn', 'benefits'];
    const hasInsuranceFields = insuranceFields.some(field => credentialData[field] !== undefined);

    if (hasInsuranceFields) return "Insurance";

    // Check for ID Card fields
    const idFields = ['fullName', 'dateOfBirth', 'gender', 'mobileNumber'];
    const hasIdFields = idFields.some(field => credentialData[field] !== undefined);

    if (hasIdFields) return "ID Card";

    return "Generic";
  };

  // UPDATED: Universal VP handler for all credential types
  const handleOnVpProcessed = (vpResult) => {
    console.log("=== VP PROCESSED ===");
    console.log("Full VP Result:", vpResult);

    setIsLoading(true);
    setVpError(null); // Clear any previous errors

    if (!vpResult) {
      console.error("VP Result is null or undefined");
      setVerificationStatus("error");
      setIsLoading(false);
      return;
    }

    try {
      console.log("VP Result Structure:", JSON.stringify(vpResult, null, 2));

      let credentialData = null;
      let detectedType = "Unknown";

      // Method 1: Direct array access
      if (Array.isArray(vpResult) && vpResult.length > 0) {
        console.log("✅ Array structure found");
        const firstItem = vpResult[0];

        if (firstItem && firstItem.vc) {
          credentialData = firstItem.vc.credentialSubject;
          console.log("✅ VC data found:", credentialData);
        } else if (firstItem && firstItem.credentialSubject) {
          credentialData = firstItem.credentialSubject;
          console.log("✅ Direct credential subject found:", credentialData);
        } else {
          credentialData = firstItem; // Direct data
        }
      }
      // Method 2: VerifiablePresentation structure
      else if (vpResult.verifiablePresentation) {
        console.log("✅ VerifiablePresentation structure found");
        const vp = vpResult.verifiablePresentation;
        if (vp.verifiableCredential && Array.isArray(vp.verifiableCredential) && vp.verifiableCredential.length > 0) {
          const firstVC = vp.verifiableCredential[0];
          credentialData = firstVC.credentialSubject;
          console.log("✅ VP credential data:", credentialData);
        }
      }
      // Method 3: Direct verifiableCredential
      else if (vpResult.verifiableCredential) {
        console.log("✅ Direct verifiableCredential found");
        const vc = Array.isArray(vpResult.verifiableCredential)
          ? vpResult.verifiableCredential[0]
          : vpResult.verifiableCredential;
        credentialData = vc.credentialSubject;
        console.log("✅ Direct VC data:", credentialData);
      }
      // Method 4: Direct credential data
      else {
        credentialData = vpResult;
        console.log("✅ Direct data structure:", credentialData);
      }

      // Agar data mil gaya hai
      if (credentialData) {
        // Detect credential type
        detectedType = detectCredentialType(credentialData);
        setCredentialType(detectedType);

        console.log(`🎉 Detected Credential Type: ${detectedType}`);
        console.log("Final credential data to display:", credentialData);

        setVpData(credentialData);
        setVerificationStatus("success");
        setShowScanner(false);
      } else {
        console.error("❌ No credential data found in any structure");
        setVerificationStatus("error");
      }

    } catch (error) {
      console.error("❌ Error processing VP result:", error);
      setVerificationStatus("error");
    } finally {
      setIsLoading(false);
    }
  };

  // UPDATED: Render credential data based on type
  const renderCredentialData = () => {
    if (!vpData) return null;

    switch (credentialType) {
      case "Farmer":
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="mb-2"><b>Full Name:</b> {vpData.fullName || "N/A"}</p>
              <p className="mb-2"><b>Gender:</b> {vpData.gender || "N/A"}</p>
              <p className="mb-2"><b>Date of Birth:</b> {vpData.dateOfBirth || "N/A"}</p>
              <p className="mb-2"><b>Farmer ID:</b> {vpData.farmerID || "N/A"}</p>
              <p className="mb-2"><b>Mobile Number:</b> {vpData.mobileNumber || "N/A"}</p>
            </div>
            <div>
              <p className="mb-2"><b>Land Area:</b> {vpData.landArea || "N/A"}</p>
              <p className="mb-2"><b>Land Ownership:</b> {vpData.landOwnershipType || "N/A"}</p>
              <p className="mb-2"><b>Primary Crop:</b> {vpData.primaryCropType || "N/A"}</p>
              <p className="mb-2"><b>Secondary Crop:</b> {vpData.secondaryCropType || "N/A"}</p>
              <p className="mb-2"><b>Address:</b> {[
                vpData.villageOrTown,
                vpData.district,
                vpData.state,
                vpData.postalCode
              ].filter(Boolean).join(", ") || "N/A"}</p>
            </div>
          </div>
        );

      case "Insurance":
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="mb-2"><b>Full Name:</b> {vpData.fullName || "N/A"}</p>
              <p className="mb-2"><b>Policy Name:</b> {vpData.policyName || "N/A"}</p>
              <p className="mb-2"><b>Policy Number:</b> {vpData.policyNumber || "N/A"}</p>
              <p className="mb-2"><b>Benefits:</b> {vpData.benefits || "N/A"}</p>
            </div>
            <div>
              <p className="mb-2"><b>Policy Issued On:</b> {vpData.policyIssuedOn || "N/A"}</p>
              <p className="mb-2"><b>Policy Expires On:</b> {vpData.policyExpiresOn || "N/A"}</p>
              <p className="mb-2"><b>Mobile:</b> {vpData.mobile || "N/A"}</p>
              <p className="mb-2"><b>Email:</b> {vpData.email || "N/A"}</p>
            </div>
          </div>
        );

      case "ID Card":
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="mb-2"><b>Full Name:</b> {vpData.fullName || "N/A"}</p>
              <p className="mb-2"><b>Gender:</b> {vpData.gender || "N/A"}</p>
              <p className="mb-2"><b>Date of Birth:</b> {vpData.dateOfBirth || vpData.dob || "N/A"}</p>
            </div>
            <div>
              <p className="mb-2"><b>Mobile Number:</b> {vpData.mobileNumber || vpData.mobile || "N/A"}</p>
              <p className="mb-2"><b>ID:</b> {vpData.id || vpData.farmerID || "N/A"}</p>
              {vpData.address && <p className="mb-2"><b>Address:</b> {vpData.address}</p>}
            </div>
          </div>
        );

      default:
        // Generic fallback - show all available fields
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.entries(vpData).map(([key, value]) => (
              <p key={key} className="mb-2">
                <b>{key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}:</b>{" "}
                {typeof value === 'string' || typeof value === 'number' ? value : JSON.stringify(value)}
              </p>
            ))}
          </div>
        );
    }
  };

  // QR processed handler
  const handleQRProcessed = (vpResult) => {
    console.log("=== QR SCAN PROCESSED ===");
    console.log("QR Scan Raw Result:", vpResult);

    if (!validateQRCode(vpResult)) {
      setVerificationStatus("error");
      setIsLoading(false);
      alert("Invalid QR code format. Please scan a valid credential QR code.");
      return;
    }

    handleOnVpProcessed(vpResult);
  };

  const handleUploadProcessed = (vpResult) => {
    console.log("=== UPLOAD PROCESSED ===");
    console.log("Upload Raw Result:", vpResult);

    if (!validateQRCode(vpResult)) {
      setVerificationStatus("error");
      setIsLoading(false);
      alert("Invalid QR code format. Please upload a valid credential QR code.");
      return;
    }

    handleOnVpProcessed(vpResult);
  };

  // UPDATED: Better error handling
  const handleError = (error, source) => {
    console.error(`=== ${source} ERROR ===`);
    console.error("Full Error Object:", error);
    console.error("Error Message:", error?.message);
    console.error("Error Stack:", error?.stack);

    // Handle specific VP errors
    if (source === "VP VERIFICATION") {
      if (error?.message?.includes("scheme does not have a registered handler") ||
          error?.message?.includes("openid4vp")) {
        console.error("❌ OPENID4VP SCHEME ERROR - Inji app required");
        setVpError("openid4vp_scheme_error");
        setVerificationStatus("error");
        setIsLoading(false);
        return;
      }
    }

    if (error?.message?.includes("Invalid QR")) {
      console.error("❌ INVALID QR CODE DETECTED");
      alert("The scanned QR code is invalid. Please try with a valid credential QR code.");
    }

    if (error?.message?.includes("network")) {
      console.error("❌ NETWORK ERROR DETECTED");
      alert("Network error occurred. Please check your connection.");
    }

    setVerificationStatus("error");
    setIsLoading(false);
    setShowScanner(false);
  };

  const handleOnQrExpired = () => {
    console.error("QR Code Expired");
    setVerificationStatus("error");
    alert("QR code expired. Please try again.");
    setShowScanner(false);
  };

  // OpenID4VP handler
  const handleOpenID4VPProcessed = (vpResult) => {
    console.log("=== OPENID4VP PROCESSED ===");
    console.log("OpenID4VP Results:", vpResult);
    handleOnVpProcessed(vpResult);
  };

  // Tab handlers
  const handleVPClick = () => {
    clearPreviousResults();
    setActiveTab("vp");
  };

  const handleScanTabClick = () => {
    clearPreviousResults();
    setActiveTab("scan");
    setShowScanner(false);
  };

  const handleStartScanClick = () => {
    setShowScanner(true);
  };

  const handleUploadClick = () => {
    clearPreviousResults();
    setActiveTab("upload");
    setShowScanner(false);
  };

  // NEW: Function to handle VP scheme error
  const renderVPErrorHelp = () => {
    return (
      <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-6 mb-6 max-w-2xl mx-auto">
        <div className="flex items-center mb-4">
          <div className="bg-yellow-100 p-3 rounded-full mr-4">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-yellow-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-yellow-800">Inji App Required</h3>
        </div>
        <p className="text-yellow-700 mb-4">
          VP Verification requires the Inji mobile app to be installed on your device.
        </p>
        <div className="space-y-2 text-sm text-yellow-600">
          <p><b>To use VP Verification:</b></p>
          <p>1. Install Inji app from Play Store/App Store</p>
          <p>2. Open this page on your mobile device</p>
          <p>3. Tap "Generate VP QR" and select Inji app when prompted</p>
        </div>
        <div className="mt-4 flex gap-4">
          <button
            onClick={() => setVpError(null)}
            className="bg-yellow-600 hover:bg-yellow-700 text-white px-4 py-2 rounded-lg text-sm font-medium"
          >
            Try Again
          </button>
          <button
            onClick={() => setActiveTab("upload")}
            className="bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded-lg text-sm font-medium"
          >
            Use Upload Instead
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-cyan-50 p-6">
      {/* Hidden File Input Styles */}
      <style>
        {`
          input[type="file"] {
            display: none !important;
            visibility: hidden !important;
            opacity: 0 !important;
            position: absolute !important;
            z-index: -1 !important;
            width: 0 !important;
            height: 0 !important;
            pointer-events: none !important;
          }

          [class*="upload"],
          [class*="file"],
          [id*="upload"],
          [id*="file"] {
            display: none !important;
            visibility: hidden !important;
            opacity: 0 !important;
          }
        `}
      </style>

      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">
            Verify credentials with ease!
          </h1>
          <p className="text-lg text-gray-600 max-w-3xl mx-auto">
            Effortlessly verify credentials with Inji Verify! Just scan the QR code or upload it for instant validation, following the steps below.
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-lg overflow-hidden mb-8">
          {/* Navigation Tabs */}
          <div className="grid grid-cols-3 bg-gradient-to-r from-red-500 to-blue-600 p-1">
            <button
              className={`py-4 px-6 text-center font-semibold text-lg transition-all duration-300 rounded-l-lg ${
                activeTab === "upload"
                  ? "bg-white text-gray-800 shadow-lg"
                  : "text-white hover:bg-white hover:bg-opacity-20"
              }`}
              onClick={handleUploadClick}
            >
              Upload QR Code
            </button>
            <button
              className={`py-4 px-6 text-center font-semibold text-lg transition-all duration-300 ${
                activeTab === "scan"
                  ? "bg-white text-gray-800 shadow-lg"
                  : "text-white hover:bg-white hover:bg-opacity-20"
              }`}
              onClick={handleScanTabClick}
            >
              Scan QR Code
            </button>
            <button
              className={`py-4 px-6 text-center font-semibold text-lg transition-all duration-300 rounded-r-lg ${
                activeTab === "vp"
                  ? "bg-white text-gray-800 shadow-lg"
                  : "text-white hover:bg-white hover:bg-opacity-20"
              }`}
              onClick={handleVPClick}
            >
              VP Verification
            </button>
          </div>

          {/* Content Area */}
          <div className="p-8">
            {/* Show VP Error Help */}
            {vpError === "openid4vp_scheme_error" && renderVPErrorHelp()}

            {/* Show Verification Result */}
            {vpData && verificationStatus === "success" ? (
              <div className="text-center">
                <h3 className="text-2xl font-bold text-gray-800 mb-2">
                  {credentialType} Credential Verified Successfully
                </h3>
                <p className="text-green-600 mb-6 font-medium">
                  ✓ {credentialType} credential has been successfully verified
                </p>

                {/* Dynamic Credential Result Box */}
                <div className="bg-gradient-to-r from-green-400 via-emerald-500 to-green-600 p-1 rounded-3xl mb-6 max-w-2xl mx-auto shadow-2xl">
                  <div className="bg-white rounded-2xl p-8 relative">

                    {/* MOSIP Logo */}
                    <div className="absolute top-4 right-4 z-10">
                      <img
                        src="https://avatars.githubusercontent.com/u/39733477?s=280&v=4"
                        className="w-20 h-22 opacity-95 object-contain"
                      />
                    </div>

                    <div className="flex justify-center mb-6">
                      <span className="bg-gradient-to-r from-emerald-500 to-green-500 text-white px-5 py-2 rounded-full text-lg font-bold shadow-lg">
                        Valid {credentialType} Credential
                      </span>
                    </div>

                    {/* Dynamic Credential Data */}
                    <div className="bg-gradient-to-br from-green-50 to-emerald-50 border border-green-100 rounded-xl p-6 shadow-inner">
                      {renderCredentialData()}
                    </div>
                  </div>
                </div>

                <button
                  onClick={clearPreviousResults}
                  className="bg-gradient-to-r from-red-500 to-blue-600 hover:from-red-600 hover:to-blue-700 text-white font-semibold py-3 px-8 rounded-lg transition-all duration-300 hover:shadow-lg"
                >
                  Verify Another Credential
                </button>
              </div>
            ) : verificationStatus === "error" && !vpError ? (
              <div className="text-center">
                <h3 className="text-2xl font-bold text-gray-800 mb-6">Verification Failed</h3>

                {/* Error Result Box */}
                <div className="bg-gradient-to-r from-red-500 to-pink-600 text-white p-8 rounded-2xl mb-6 max-w-2xl mx-auto shadow-lg">
                  <div className="bg-white text-gray-800 p-6 rounded-lg shadow-inner">
                    <div className="flex items-center justify-center mb-4">
                      <span className="text-2xl mr-2">❌</span>
                      <span className="text-lg font-semibold">Unable to process the credential</span>
                    </div>
                    <p className="text-gray-600">Please try again with a valid QR code or credential.</p>
                  </div>
                </div>

                <button
                  onClick={clearPreviousResults}
                  className="bg-gradient-to-r from-red-500 to-blue-600 hover:from-red-600 hover:to-blue-700 text-white font-semibold py-3 px-8 rounded-lg transition-all duration-300 hover:shadow-lg"
                >
                  Try Again
                </button>
              </div>
            ) : (
              /* Normal QR Code Display Box */
              <div className="text-center">
                <h3 className="text-2xl font-bold text-gray-800 mb-6">
                  {activeTab === "upload" && "Upload QR Code"}
                  {activeTab === "scan" && !showScanner && "Scan QR Code"}
                  {activeTab === "scan" && showScanner && "Scanning QR Code"}
                  {activeTab === "vp" && "VP Verification QR Code"}
                </h3>

                <p className="text-gray-600 mb-6">
                  {activeTab === "upload" && "Upload a QR code image to verify credentials"}
                  {activeTab === "scan" && !showScanner && "Click the button below to start scanning QR code"}
                  {activeTab === "scan" && showScanner && "Position the QR code within the frame to scan"}
                  {activeTab === "vp" && "Scan this QR code with your Inji app to verify credentials"}
                </p>

                {/* Main QR Code Box */}
                <div className="rounded-2xl p-12 mb-6 max-w-2xl mx-auto border-2 border-dashed border-gray-300 flex items-center justify-center min-h-[200px]">

                  {/* UPLOAD SECTION */}
                  {activeTab === "upload" && !showScanner && (
                    <div className="flex flex-col items-center justify-center w-full">
                      <QRCodeVerification
                        verifyServiceUrl="https://injiverify.dst-dev.mosip.net/v1/verify"
                        onVCProcessed={handleUploadProcessed}
                        onError={(e) => handleError(e, "UPLOAD")}
                        triggerElement={<span style={{ display: 'none' }} />}
                        isEnableScan={false}
                        isEnableUpload={true}
                        uploadButtonId="custom-upload-qr"
                        uploadButtonStyle={{ display: "none" }}
                      />

                      {/* Custom Upload Box */}
                      <div className="relative mx-auto w-[260px] h-[260px] flex flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-[#fff7f5] to-[#f8f6ff] shadow-md border border-gray-200">
                        <div className="absolute top-0 left-0 w-10 h-10 border-t-4 border-l-4 border-[#ff5e5e] rounded-tl-xl"></div>
                        <div className="absolute top-0 right-0 w-10 h-10 border-t-4 border-r-4 border-[#9a4eff] rounded-tr-xl"></div>
                        <div className="absolute bottom-0 left-0 w-10 h-10 border-b-4 border-l-4 border-[#ff5e5e] rounded-bl-xl"></div>
                        <div className="absolute bottom-0 right-0 w-10 h-10 border-b-4 border-r-4 border-[#9a4eff] rounded-br-xl"></div>

                        <div className="w-16 h-16 bg-gradient-to-br from-[#ffb5b5] to-[#c9a7ff] rounded-lg mb-6 flex items-center justify-center">
                          <div className="grid grid-cols-2 gap-1">
                            <div className="w-3 h-3 bg-white rounded-sm"></div>
                            <div className="w-3 h-3 bg-white rounded-sm"></div>
                            <div className="w-3 h-3 bg-white rounded-sm"></div>
                            <div className="w-3 h-3 bg-gray-300 rounded-sm"></div>
                          </div>
                        </div>

                        <button
                          onClick={() => document.getElementById("custom-upload-qr")?.click()}
                          className="flex items-center justify-center gap-2 border border-[#ff5e5e] text-[#ff5e5e] hover:bg-[#ff5e5e] hover:text-white transition-all duration-300 font-semibold py-2 px-6 rounded-lg"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5-5m0 0l5 5m-5-5v12" />
                          </svg>
                          Upload
                        </button>
                      </div>

                      <div className="text-sm text-gray-500 max-w-2xl mx-auto mt-6 text-center">

                        <p>File formats: PNG/JPEG/JPG/PDF (10KB to 5MB)</p>
                      </div>
                    </div>
                  )}

                  {/* SCAN QR CODE SECTION */}
                  {activeTab === "scan" && !showScanner && (
                    <div className="flex flex-col items-center justify-center w-full">
                      <div className="relative mx-auto w-[260px] h-[260px] flex flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-[#f5fbff] to-[#f0f7ff] shadow-md border border-gray-200">
                        <div className="absolute top-0 left-0 w-10 h-10 border-t-4 border-l-4 border-[#4e79ff] rounded-tl-xl"></div>
                        <div className="absolute top-0 right-0 w-10 h-10 border-t-4 border-r-4 border-[#ff4e8d] rounded-tr-xl"></div>
                        <div className="absolute bottom-0 left-0 w-10 h-10 border-b-4 border-l-4 border-[#4e79ff] rounded-bl-xl"></div>
                        <div className="absolute bottom-0 right-0 w-10 h-10 border-b-4 border-r-4 border-[#ff4e8d] rounded-br-xl"></div>

                        <div className="w-16 h-16 bg-gradient-to-br from-[#4e79ff] to-[#ff4e8d] rounded-lg mb-6 flex items-center justify-center">
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
                          </svg>
                        </div>

                        <button
                          onClick={handleStartScanClick}
                          className="flex items-center justify-center gap-2 border border-[#4e79ff] text-[#4e79ff] hover:bg-[#4e79ff] hover:text-white transition-all duration-300 font-semibold py-2 px-6 rounded-lg"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
                          </svg>
                          Start Scan
                        </button>
                      </div>
                    </div>
                  )}

                  {/* SCANNING IN PROGRESS */}
                  {activeTab === "scan" && showScanner && (
                    <div className="flex flex-col items-center justify-center w-full">
                      <div className="bg-white rounded-lg p-4 mb-6 w-full max-w-md">
                        <QRCodeVerification
                          verifyServiceUrl="https://injiverify.dst-dev.mosip.net/v1/verify"
                          onVCProcessed={handleQRProcessed}
                          onError={(e) => handleError(e, "SCAN")}
                          isEnableScan={true}
                          isEnableUpload={false}
                          onScanStarted={() => console.log("📱 Scan started...")}
                          onScanStopped={() => console.log("📱 Scan stopped...")}
                        />
                      </div>

                      <button
                        onClick={() => setShowScanner(false)}
                        className="bg-gradient-to-r from-gray-600 to-gray-700 hover:from-gray-700 hover:to-gray-800 text-white font-semibold py-3 px-8 rounded-lg transition-all duration-300"
                      >
                        Stop Scan
                      </button>
                    </div>
                  )}

                  {/* VP VERIFICATION SECTION */}
                  {activeTab === "vp" && (
                    <div className="flex flex-col items-center justify-center w-full">
                      <div className="relative mx-auto w-[260px] h-[260px] flex flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-[#fff7f5] to-[#f8f6ff] shadow-md border border-gray-200">
                        <div className="absolute top-0 left-0 w-10 h-10 border-t-4 border-l-4 border-[#ff5e5e] rounded-tl-xl"></div>
                        <div className="absolute top-0 right-0 w-10 h-10 border-t-4 border-r-4 border-[#4e79ff] rounded-tr-xl"></div>
                        <div className="absolute bottom-0 left-0 w-10 h-10 border-b-4 border-l-4 border-[#ff5e5e] rounded-bl-xl"></div>
                        <div className="absolute bottom-0 right-0 w-10 h-10 border-b-4 border-r-4 border-[#4e79ff] rounded-br-xl"></div>

                        <div className="w-16 h-16 bg-gradient-to-br from-[#ff5e5e] to-[#4e79ff] rounded-lg mb-6 flex items-center justify-center">
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                          </svg>
                        </div>

                        <OpenID4VPVerification
                          triggerElement={
                            <button className="flex items-center justify-center gap-2 border border-[#ff5e5e] text-[#ff5e5e] hover:bg-gradient-to-r hover:from-[#ff5e5e] hover:to-[#4e79ff] hover:text-white transition-all duration-300 font-semibold py-2 px-6 rounded-lg">
                              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
                              </svg>
                              Generate VP QR
                            </button>
                          }
                          protocol="openid4vp://"
                          clientId="https://public-camels-send.loca.lt"
                          verifyServiceUrl="https://injiverify.dst-dev.mosip.net/v1/verify"
                          presentationDefinition={presentationDefinition}
                          onVPProcessed={handleOpenID4VPProcessed}
                          onError={(err) => handleError(err, "VP VERIFICATION")}
                          onQrCodeExpired={handleOnQrExpired}
                        />
                      </div>

                      {/* VP Help Text */}
                      <div className="mt-6 text-sm text-gray-600 max-w-md text-center">
                        <p>• Make sure: Inji app is installed on your mobile device</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Loading State */}
        {isLoading && (
          <div className="mt-8 text-center">
            <div className="inline-flex items-center px-4 py-2 bg-blue-100 text-blue-800 rounded-lg">
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-800 mr-2"></div>
              Processing credentials...
            </div>
          </div>
        )}
      </div>
    </div>
  );
}