import { Navigate } from "react-router-dom";
import {
    clearAdminSession,
    getStoredAdminToken,
    isAdminTokenValid,
} from "../utils/adminAuthToken";

const ProtectedRoute = ({ children }) => {
    const token = getStoredAdminToken();

    if (!token || !isAdminTokenValid(token)) {
        clearAdminSession();
        return <Navigate to="/login" replace />;
    }

    return children;
};

export default ProtectedRoute;
